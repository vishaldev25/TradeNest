import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { clerkMiddleware } from "@clerk/express";

import { env } from "./config/env.js";

// Performance and security middleware
import { globalRateLimit } from "./middleware/rateLimitMiddleware.js";
import {
  cachePublicGet,
  invalidateOnMutation,
} from "./middleware/cacheMiddleware.js";

// Routes
import healthRoutes from "./routes/healthRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import productRoutes from "./routes/productRoutes.js";
import categoryRoutes from "./routes/categoryRoutes.js";
import uploadRoutes from "./routes/uploadRoutes.js";
import cartRoutes from "./routes/cartRoutes.js";
import wishlistRoutes from "./routes/wishlistRoutes.js";
import addressRoutes from "./routes/addressRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import offerRoutes from "./routes/offerRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import reviewRoutes from "./routes/reviewRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";

// Error middleware
import { notFound, errorHandler } from "./middleware/errorMiddleware.js";

const app = express();

// Security
app.disable("x-powered-by");
app.use(helmet());

// CORS configuration
app.use(
  cors({
    origin: (origin, callback) => {
      if (
        !origin ||
        env.ALLOWED_ORIGINS.includes(origin) ||
        /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)
      ) {
        return callback(null, true);
      }

      const error = new Error("Origin not allowed by CORS");
      error.statusCode = 403;
      return callback(error);
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    exposedHeaders: [
      "X-Cache",
      "X-RateLimit-Limit",
      "X-RateLimit-Remaining",
      "X-RateLimit-Reset",
      "Retry-After",
    ],
    credentials: false,
  })
);

// Logging
app.use(morgan("dev"));

// Root API
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to TradeNest API",
    version: "1.0.0",
  });
});

// Health APIs
app.use("/api/health", healthRoutes);

// Global API rate limiting
app.use("/api", globalRateLimit);

// JSON parser
app.use(express.json({ limit: "1mb" }));

// Register Clerk GLOBALLY on /api so getAuth() works on ALL routes
app.use(
  "/api",
  clerkMiddleware({
    publishableKey: env.CLERK_PUBLISHABLE_KEY,
    secretKey: env.CLERK_SECRET_KEY,
  })
);

// Automatic cache invalidation
app.use("/api", invalidateOnMutation);

// User APIs
app.use("/api/users", userRoutes);

// Product APIs with caching
app.use("/api/products", cachePublicGet("products", 30), productRoutes);

// Category APIs with caching
app.use("/api/categories", cachePublicGet("categories", 300), categoryRoutes);

// Upload APIs
app.use("/api/uploads", uploadRoutes);

// Cart APIs
app.use("/api/cart", cartRoutes);

// Wishlist APIs
app.use("/api/wishlist", wishlistRoutes);

// Address APIs
app.use("/api/addresses", addressRoutes);

// Order APIs
app.use("/api/orders", orderRoutes);

// Negotiation APIs
app.use("/api/offers", offerRoutes);

// Chat APIs
app.use("/api/chat", chatRoutes);

// Review APIs
app.use("/api/reviews", reviewRoutes);

// Admin APIs
app.use("/api/admin", adminRoutes);

// Error handling
app.use(notFound);
app.use(errorHandler);

export default app;