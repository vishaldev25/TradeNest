import mongoose from "mongoose";
import { createHash } from "node:crypto";

import Order from "../models/Order.js";
import Product from "../models/Product.js";
import Cart from "../models/Cart.js";
import User from "../models/User.js";

import { ApiError } from "../utils/ApiError.js";

// Generate a stable fingerprint of the checkout request
const generateRequestHash = (data) => {
  const normalizedData = {
    addressId: data.addressId,
    paymentMethod: data.paymentMethod,
    items: [...data.items].sort((a, b) =>
      a.productId.localeCompare(b.productId)
    ),
  };

  return createHash("sha256")
    .update(JSON.stringify(normalizedData))
    .digest("hex");
};

// Return existing order for a repeated request
const checkExistingOrder = (order, requestHash) => {
  if (order.requestHash !== requestHash) {
    throw new ApiError(
      409,
      "Idempotency key already used for a different checkout"
    );
  }

  return {
    order,
    reused: true,
  };
};

// Create an order using a MongoDB transaction
export const placeOrder = async (buyerId, data) => {
  const requestHash = generateRequestHash(data);

  const idempotencyFilter = {
    buyerId,
    idempotencyKey: data.idempotencyKey,
  };

  // Check for an already completed request
  const previousOrder = await Order.findOne(idempotencyFilter).select(
    "+requestHash"
  );

  if (previousOrder) {
    return checkExistingOrder(previousOrder, requestHash);
  }

  try {
    return await mongoose.connection.transaction(async (session) => {
      // Check again inside the transaction
      const existingOrder = await Order.findOne(idempotencyFilter)
        .select("+requestHash")
        .session(session);

      if (existingOrder) {
        return checkExistingOrder(existingOrder, requestHash);
      }

      // Read authenticated buyer
      const buyer = await User.findOne({
        _id: buyerId,
        isActive: true,
      }).session(session);

      if (!buyer) {
        throw new ApiError(404, "Buyer not found");
      }

      // Validate delivery address ownership
      const address = buyer.addresses.find(
        (item) => String(item._id) === data.addressId
      );

      if (!address) {
        throw new ApiError(404, "Delivery address not found");
      }

      // Load shopping cart
      const cart = await Cart.findById(buyerId).session(session);

      if (!cart || cart.items.length === 0) {
        throw new ApiError(400, "Cart is empty");
      }

      const cartMap = new Map(
        cart.items.map((item) => [String(item.productId), item.quantity])
      );

      const orderItems = [];
      let subtotalPaise = 0;
      let sellerId = null;

      // Validate products and reduce inventory
      for (const item of data.items) {
        if (cartMap.get(item.productId) !== item.quantity) {
          throw new ApiError(
            409,
            "Cart quantities changed. Refresh your cart."
          );
        }

        const product = await Product.findOne({
          _id: item.productId,
          status: "active",
        })
          .select("+reservation")
          .session(session);

        if (!product) {
          throw new ApiError(404, "Product unavailable");
        }

        // Prevent purchasing own product
        if (String(product.sellerId) === String(buyerId)) {
          throw new ApiError(400, "Cannot purchase your own product");
        }

        // One seller per order
        if (!sellerId) {
          sellerId = product.sellerId;
        }

        if (String(sellerId) !== String(product.sellerId)) {
          throw new ApiError(
            400,
            "Checkout products from one seller at a time"
          );
        }

        const now = new Date();
        const activeReservation =
          product.reservation?.expiresAt &&
          new Date(product.reservation.expiresAt) > now
            ? product.reservation
            : null;

        let unitPricePaise = product.pricePaise;

        if (activeReservation) {
          if (String(activeReservation.buyerId) !== String(buyerId)) {
            throw new ApiError(
              409,
              `${product.name} is reserved for another buyer`
            );
          }
          unitPricePaise = activeReservation.amountPaise;
        }

        // Verify current price (or accepted offer price)
        if (unitPricePaise !== item.expectedPricePaise) {
          throw new ApiError(409, `Price changed for ${product.name}`);
        }

        // Used products are unique listings
        if (product.type === "used" && item.quantity !== 1) {
          throw new ApiError(400, "Used products allow only one unit");
        }

        // Atomic stock reduction (and clear reservation if used)
        const stockUpdate = await Product.updateOne(
          {
            _id: product._id,
            status: "active",
            stock: { $gte: item.quantity },
          },
          {
            $inc: { stock: -item.quantity },
            ...(activeReservation ? { $unset: { reservation: "" } } : {}),
          },
          { session }
        );

        if (stockUpdate.modifiedCount !== 1) {
          throw new ApiError(409, `Insufficient stock for ${product.name}`);
        }

        // Calculate server-side totals
        const itemSubtotal = unitPricePaise * item.quantity;
        subtotalPaise += itemSubtotal;

        orderItems.push({
          productId: product._id,
          name: product.name,
          image: product.images[0]?.url || "",
          type: product.type,
          quantity: item.quantity,
          unitPricePaise,
          subtotalPaise: itemSubtotal,
        });
      }

      // Verify seller account
      const seller = await User.findOne({
        _id: sellerId,
        isActive: true,
        roles: { $in: ["seller", "admin"] },
      }).session(session);

      if (!seller) {
        throw new ApiError(409, "Seller is unavailable");
      }

      // Create order
      const [order] = await Order.create(
        [
          {
            buyerId,
            sellerId,
            items: orderItems,
            deliveryAddress: {
              fullName: address.fullName,
              phone: address.phone,
              street: address.street,
              city: address.city,
              state: address.state,
              postalCode: address.postalCode,
              country: address.country,
            },
            subtotalPaise,
            totalPaise: subtotalPaise,
            currency: "INR",
            paymentMethod: "cod",
            paymentStatus: "pending",
            status: "placed",
            statusHistory: [
              {
                status: "placed",
                updatedAt: new Date(),
              },
            ],
            idempotencyKey: data.idempotencyKey,
            requestHash,
          },
        ],
        { session }
      );

      // Remove purchased products from the cart
      const purchasedIds = new Set(data.items.map((item) => item.productId));

      cart.items = cart.items.filter(
        (item) => !purchasedIds.has(String(item.productId))
      );

      await cart.save({ session });

      return {
        order,
        reused: false,
      };
    });
  } catch (error) {
    // Handle a duplicate concurrent checkout request
    if (error.code === 11000) {
      const existingOrder = await Order.findOne(idempotencyFilter).select(
        "+requestHash"
      );

      if (existingOrder) {
        return checkExistingOrder(existingOrder, requestHash);
      }
    }

    if (error.name === "VersionError") {
      throw new ApiError(
        409,
        "Cart changed during checkout. Please retry."
      );
    }

    throw error;
  }
};

// Cancel order and restore stock
export const cancelOrderById = async (orderId, userId) => {
  return mongoose.connection.transaction(async (session) => {
    const order = await Order.findOneAndUpdate(
      {
        _id: orderId,
        $or: [{ buyerId: userId }, { sellerId: userId }],
        status: { $in: ["placed", "confirmed"] },
        paymentMethod: "cod",
        paymentStatus: "pending",
      },
      {
        $set: { status: "cancelled" },
        $push: {
          statusHistory: {
            status: "cancelled",
            updatedAt: new Date(),
          },
        },
      },
      {
        session,
        returnDocument: "after",
      }
    );

    if (!order) {
      throw new ApiError(409, "Order cannot be cancelled");
    }

    // Restore purchased inventory
    for (const item of order.items) {
      const result = await Product.updateOne(
        { _id: item.productId },
        { $inc: { stock: item.quantity } },
        { session }
      );

      if (result.matchedCount !== 1) {
        throw new ApiError(409, "Unable to restore product inventory");
      }
    }

    return order;
  });
};