import express from "express";
import { clerkMiddleware } from "@clerk/express";

import { env } from "../config/env.js";
import {
  createProduct,
  getProducts,
  getProductById,
  getMyProducts,
  updateProduct,
  restockProduct,
  archiveProduct,
  unarchiveProduct,
  deleteProduct,
} from "../controllers/productController.js";

import {
  requireAuth,
  requireUser,
  requireRole,
} from "../middleware/authMiddleware.js";
import { validateBody } from "../middleware/validateMiddleware.js";
import {
  createProductSchema,
  updateProductSchema,
  restockProductSchema,
} from "../validators/productValidator.js";

const router = express.Router();

// Ensure Clerk auth context is always attached before any protected route
const attachClerk = clerkMiddleware({
  publishableKey: env.CLERK_PUBLISHABLE_KEY,
  secretKey: env.CLERK_SECRET_KEY,
});

// Public routes
router.get("/", getProducts);

// Seller routes (keep /my-products before /:id)
router.get(
  "/my-products",
  attachClerk,
  requireAuth,
  requireUser,
  requireRole("seller", "admin"),
  getMyProducts
);
router.post(
  "/",
  attachClerk,
  requireAuth,
  requireUser,
  requireRole("seller", "admin"),
  validateBody(createProductSchema),
  createProduct
);
router.patch(
  "/:id",
  attachClerk,
  requireAuth,
  requireUser,
  requireRole("seller", "admin"),
  validateBody(updateProductSchema),
  updateProduct
);
router.patch(
  "/:id/restock",
  attachClerk,
  requireAuth,
  requireUser,
  requireRole("seller", "admin"),
  validateBody(restockProductSchema),
  restockProduct
);
router.patch(
  "/:id/archive",
  attachClerk,
  requireAuth,
  requireUser,
  requireRole("seller", "admin"),
  archiveProduct
);
router.patch(
  "/:id/unarchive",
  attachClerk,
  requireAuth,
  requireUser,
  requireRole("seller", "admin"),
  unarchiveProduct
);
router.delete(
  "/:id",
  attachClerk,
  requireAuth,
  requireUser,
  requireRole("seller", "admin"),
  deleteProduct
);

// Public single-product route
router.get("/:id", getProductById);

export default router;