import mongoose from "mongoose";

import Product from "../models/Product.js";
import Category from "../models/Category.js";
import Order from "../models/Order.js";

import { ApiError } from "../utils/ApiError.js";
import { unreservedProductFilter } from "../services/offerService.js";
import { productQuerySchema } from "../validators/productValidator.js";

const validateId = (id) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw new ApiError(400, "Invalid product ID");
  }
};

const checkCategory = async (categoryId) => {
  const category = await Category.findOne({
    _id: categoryId,
    isActive: true,
  });

  if (!category) {
    throw new ApiError(404, "Category not found");
  }
};

// Create product
export const createProduct = async (req, res, next) => {
  try {
    const data = req.validatedBody;
    await checkCategory(data.categoryId);

    const product = await Product.create({
      ...data,
      sellerId: req.user._id,
    });

    res.status(201).json({
      success: true,
      message: "Product created successfully",
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

// Get public products
export const getProducts = async (req, res, next) => {
  try {
    const result = productQuerySchema.safeParse(req.query);

    if (!result.success) {
      throw new ApiError(
        400,
        result.error.issues.map((i) => i.message).join(", ")
      );
    }

    const query = result.data;

    const filter = {
      status: "active",
      stock: { $gt: 0 },
      ...unreservedProductFilter(),
    };

    if (query.search) {
      filter.$text = { $search: query.search };
    }

    if (query.type) {
      filter.type = query.type;
    }

    if (query.categoryId) {
      filter.categoryId = query.categoryId;
    }

    if (query.condition) {
      filter.condition = query.condition;
    }

    if (query.location) {
      filter.location = query.location;
    }

    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      filter.pricePaise = {};

      if (query.minPrice !== undefined) {
        filter.pricePaise.$gte = query.minPrice;
      }

      if (query.maxPrice !== undefined) {
        filter.pricePaise.$lte = query.maxPrice;
      }
    }

    const sorting = {
      latest: { createdAt: -1, _id: -1 },
      "price-low": { pricePaise: 1, _id: 1 },
      "price-high": { pricePaise: -1, _id: 1 },
    };

    const skip = (query.page - 1) * query.limit;

    const [products, total] = await Promise.all([
      Product.find(filter)
        .populate("categoryId", "name slug")
        .sort(sorting[query.sort])
        .skip(skip)
        .limit(query.limit)
        .lean(),
      Product.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: products,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    });
  } catch (error) {
    next(error);
  }
};

// Get single product
export const getProductById = async (req, res, next) => {
  try {
    validateId(req.params.id);

    const product = await Product.findOne({
      _id: req.params.id,
      status: "active",
    })
      .populate("categoryId", "name slug")
      .populate("sellerId", "firstName lastName profileImage")
      .lean();

    if (!product) {
      throw new ApiError(404, "Product not found");
    }

    res.status(200).json({
      success: true,
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

// Get logged-in seller's products
export const getMyProducts = async (req, res, next) => {
  try {
    const result = productQuerySchema.safeParse(req.query);

    if (!result.success) {
      throw new ApiError(400, "Invalid pagination");
    }

    const { page, limit } = result.data;
    const filter = { sellerId: req.user._id };

    const [products, total] = await Promise.all([
      Product.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Product.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: products,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
};

// Update own product
export const updateProduct = async (req, res, next) => {
  try {
    validateId(req.params.id);

    if (req.validatedBody.categoryId) {
      await checkCategory(req.validatedBody.categoryId);
    }

    const product = await Product.findOneAndUpdate(
      {
        _id: req.params.id,
        sellerId: req.user._id,
        status: "active",
      },
      { $set: req.validatedBody },
      {
        returnDocument: "after",
        runValidators: true,
      }
    );

    if (!product) {
      throw new ApiError(404, "Product not found");
    }

    res.status(200).json({
      success: true,
      message: "Product updated successfully",
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

// Increase new-product stock
export const restockProduct = async (req, res, next) => {
  try {
    validateId(req.params.id);
    const { quantity } = req.validatedBody;

    const product = await Product.findOneAndUpdate(
      {
        _id: req.params.id,
        sellerId: req.user._id,
        type: "new",
        status: "active",
        stock: { $lte: 10000 - quantity },
      },
      { $inc: { stock: quantity } },
      { returnDocument: "after" }
    );

    if (!product) {
      throw new ApiError(409, "Product unavailable or stock limit exceeded");
    }

    res.status(200).json({
      success: true,
      message: "Stock updated successfully",
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

// Archive own product (temporarily hide from marketplace)
export const archiveProduct = async (req, res, next) => {
  try {
    validateId(req.params.id);

    const product = await Product.findOneAndUpdate(
      {
        _id: req.params.id,
        sellerId: req.user._id,
        status: "active",
      },
      { $set: { status: "archived" } },
      { returnDocument: "after" }
    );

    if (!product) {
      throw new ApiError(404, "Active product not found");
    }

    res.status(200).json({
      success: true,
      message: "Listing archived (hidden from marketplace).",
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

// Unarchive own product (restore back to active)
export const unarchiveProduct = async (req, res, next) => {
  try {
    validateId(req.params.id);

    const product = await Product.findOneAndUpdate(
      {
        _id: req.params.id,
        sellerId: req.user._id,
        status: "archived",
      },
      { $set: { status: "active" } },
      { returnDocument: "after" }
    );

    if (!product) {
      throw new ApiError(404, "Archived product not found");
    }

    res.status(200).json({
      success: true,
      message: "Listing restored to active marketplace.",
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

// Permanently delete mistaken listing (or archive safely if past orders exist)
export const deleteProduct = async (req, res, next) => {
  try {
    validateId(req.params.id);

    const product = await Product.findOne({
      _id: req.params.id,
      sellerId: req.user._id,
    });

    if (!product) {
      throw new ApiError(404, "Product not found");
    }

    const hasOrders = await Order.exists({ "items.productId": product._id });

    if (hasOrders) {
      product.status = "archived";
      await product.save();

      return res.status(200).json({
        success: true,
        action: "archived",
        message:
          "This listing has past orders, so it was archived instead of permanently deleted.",
      });
    }

    await Product.deleteOne({ _id: product._id });

    res.status(200).json({
      success: true,
      action: "deleted",
      message: "Listing permanently deleted.",
    });
  } catch (error) {
    next(error);
  }
};