import mongoose from "mongoose";

import User from "../models/User.js";
import Product from "../models/Product.js";
import Order from "../models/Order.js";
import Review from "../models/Review.js";
import AdminLog from "../models/AdminLog.js";

import {
  adminObjectIdSchema,
  adminPaginationSchema,
  userStatusSchema,
  moderationSchema,
  analyticsSchema,
  adminUserQuerySchema,
  adminProductQuerySchema,
  adminOrderQuerySchema,
} from "../validators/adminValidator.js";

// Error helper
const createError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// Validation helper
const validate = (schema, data) => {
  const result = schema.safeParse(data);

  if (!result.success) {
    throw createError(
      400,
      result.error.issues.map((issue) => issue.message).join(", ")
    );
  }

  return result.data;
};

// Transaction helper
const runTransaction = async (callback) => {
  const session = await mongoose.startSession();

  try {
    return await session.withTransaction(() => callback(session));
  } finally {
    await session.endSession();
  }
};

// Audit log helper
const createAuditLog = async (adminId, action, targetId, reason, session) => {
  await AdminLog.create(
    [
      {
        adminId,
        action,
        targetId,
        reason,
      },
    ],
    { session }
  );
};

// Common pagination helper
const paginate = async ({ model, filter, page, limit, select }) => {
  const [data, total] = await Promise.all([
    model
      .find(filter)
      .select(select)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    model.countDocuments(filter),
  ]);

  return {
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// Dashboard statistics
export const getDashboard = async (req, res, next) => {
  try {
    const [
      totalUsers,
      activeUsers,
      suspendedUsers,
      totalSellers,
      totalProducts,
      activeProducts,
      usedProducts,
      newProducts,
      totalOrders,
      deliveredOrders,
      cancelledOrders,
      totalReviews,
      financialStats,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ isActive: true }),
      User.countDocuments({ isActive: false }),
      User.countDocuments({ roles: "seller", isActive: true }),
      Product.countDocuments(),
      Product.countDocuments({ status: "active" }),
      Product.countDocuments({ type: "used", status: "active" }),
      Product.countDocuments({ type: "new", status: "active" }),
      Order.countDocuments(),
      Order.countDocuments({ status: "delivered" }),
      Order.countDocuments({ status: "cancelled" }),
      Review.countDocuments(),
      Order.aggregate([
        { $match: { status: "delivered" } },
        {
          $group: {
            _id: null,
            deliveredValuePaise: { $sum: "$totalPaise" },
            paidDeliveredValuePaise: {
              $sum: {
                $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$totalPaise", 0],
              },
            },
          },
        },
      ]),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        users: {
          total: totalUsers,
          active: activeUsers,
          suspended: suspendedUsers,
          sellers: totalSellers,
        },
        products: {
          total: totalProducts,
          active: activeProducts,
          used: usedProducts,
          new: newProducts,
        },
        orders: {
          total: totalOrders,
          delivered: deliveredOrders,
          cancelled: cancelledOrders,
        },
        reviews: {
          total: totalReviews,
        },
        financials: {
          currency: "INR",
          deliveredValuePaise: financialStats[0]?.deliveredValuePaise || 0,
          paidDeliveredValuePaise:
            financialStats[0]?.paidDeliveredValuePaise || 0,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

// Get all users
export const getAdminUsers = async (req, res, next) => {
  try {
    const { page, limit, status } = validate(adminUserQuerySchema, req.query);
    const filter = {};

    if (status === "active") filter.isActive = true;
    if (status === "suspended") filter.isActive = false;

    const result = await paginate({
      model: User,
      filter,
      page,
      limit,
      select:
        "firstName lastName email profileImage roles isActive createdAt updatedAt",
    });

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

// Suspend or activate user
export const updateUserStatus = async (req, res, next) => {
  try {
    const userId = validate(adminObjectIdSchema, req.params.userId);
    const { isActive, reason } = validate(userStatusSchema, req.body);

    if (userId.toLowerCase() === req.user._id.toString()) {
      throw createError(400, "You cannot modify your own account status");
    }

    const user = await runTransaction(async (session) => {
      const updatedUser = await User.findOneAndUpdate(
        {
          _id: userId,
          roles: { $ne: "admin" },
          isActive: !isActive,
        },
        { $set: { isActive } },
        {
          returnDocument: "after",
          runValidators: true,
          session,
        }
      ).select("firstName lastName email roles isActive");

      if (!updatedUser) {
        throw createError(
          409,
          "User not found, protected, or already in requested state"
        );
      }

      await createAuditLog(
        req.user._id,
        isActive ? "user.activate" : "user.suspend",
        updatedUser._id,
        reason,
        session
      );

      return updatedUser;
    });

    return res.status(200).json({
      success: true,
      message: isActive
        ? "User activated successfully"
        : "User suspended successfully",
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

// Get all products
export const getAdminProducts = async (req, res, next) => {
  try {
    const { page, limit, status } = validate(
      adminProductQuerySchema,
      req.query
    );
    const filter = {};

    if (status !== "all") filter.status = status;

    const result = await paginate({
      model: Product,
      filter,
      page,
      limit,
      select:
        "name sellerId categoryId type condition pricePaise stock images status createdAt updatedAt",
    });

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

// Archive inappropriate listing
export const archiveProduct = async (req, res, next) => {
  try {
    const productId = validate(adminObjectIdSchema, req.params.productId);
    const { reason } = validate(moderationSchema, req.body);

    const product = await runTransaction(async (session) => {
      const updatedProduct = await Product.findOneAndUpdate(
        {
          _id: productId,
          status: "active",
          $or: [
            { reservation: { $exists: false } },
            { reservation: null },
            { "reservation.expiresAt": { $lte: new Date() } },
          ],
        },
        { $set: { status: "archived" } },
        {
          returnDocument: "after",
          runValidators: true,
          session,
        }
      );

      if (!updatedProduct) {
        throw createError(
          409,
          "Product not found, already archived, or actively reserved"
        );
      }

      await createAuditLog(
        req.user._id,
        "product.archive",
        updatedProduct._id,
        reason,
        session
      );

      return updatedProduct;
    });

    return res.status(200).json({
      success: true,
      message: "Product archived successfully",
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

// Get all orders
export const getAdminOrders = async (req, res, next) => {
  try {
    const { page, limit, status } = validate(adminOrderQuerySchema, req.query);
    const filter = {};

    if (status !== "all") filter.status = status;

    const result = await paginate({
      model: Order,
      filter,
      page,
      limit,
      select:
        "buyerId sellerId items totalPaise currency paymentMethod paymentStatus status createdAt updatedAt",
    });

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

// Get all reviews
export const getAdminReviews = async (req, res, next) => {
  try {
    const { page, limit } = validate(adminPaginationSchema, req.query);

    const result = await paginate({
      model: Review,
      filter: {},
      page,
      limit,
      select:
        "buyerId orderId reviewType targetId rating title comment verifiedPurchase createdAt",
    });

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

// Delete inappropriate review
export const moderateReview = async (req, res, next) => {
  try {
    const reviewId = validate(adminObjectIdSchema, req.params.reviewId);
    const { reason } = validate(moderationSchema, req.body);

    await runTransaction(async (session) => {
      const review = await Review.findOneAndDelete(
        { _id: reviewId },
        { session }
      );

      if (!review) {
        throw createError(404, "Review not found");
      }

      await createAuditLog(
        req.user._id,
        "review.delete",
        review._id,
        reason,
        session
      );
    });

    return res.status(200).json({
      success: true,
      message: "Review removed by administrator",
    });
  } catch (error) {
    next(error);
  }
};

// Get sales analytics
export const getSalesAnalytics = async (req, res, next) => {
  try {
    const { days } = validate(analyticsSchema, req.query);

    const startDate = new Date();
    startDate.setUTCHours(0, 0, 0, 0);
    startDate.setUTCDate(startDate.getUTCDate() - (days - 1));

    const results = await Order.aggregate([
      {
        $match: {
          status: "delivered",
          createdAt: { $gte: startDate, $lte: new Date() },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: "%Y-%m-%d",
              date: "$createdAt",
              timezone: "UTC",
            },
          },
          orders: { $sum: 1 },
          deliveredValuePaise: { $sum: "$totalPaise" },
          paidValuePaise: {
            $sum: {
              $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$totalPaise", 0],
            },
          },
        },
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          _id: 0,
          date: "$_id",
          orders: 1,
          deliveredValuePaise: 1,
          paidValuePaise: 1,
        },
      },
    ]);

    const totals = results.reduce(
      (acc, item) => {
        acc.orders += item.orders;
        acc.deliveredValuePaise += item.deliveredValuePaise;
        acc.paidValuePaise += item.paidValuePaise;
        return acc;
      },
      { orders: 0, deliveredValuePaise: 0, paidValuePaise: 0 }
    );

    return res.status(200).json({
      success: true,
      currency: "INR",
      periodDays: days,
      groupedBy: "orderCreationDate",
      timezone: "UTC",
      totals,
      data: results,
    });
  } catch (error) {
    next(error);
  }
};

// Get admin activity logs
export const getAdminLogs = async (req, res, next) => {
  try {
    const { page, limit } = validate(adminPaginationSchema, req.query);

    const result = await paginate({
      model: AdminLog,
      filter: {},
      page,
      limit,
      select: "adminId action targetId reason createdAt",
    });

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};