import { getAuth, verifyToken } from "@clerk/express";
import User from "../models/User.js";
import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";

// Extract authenticated Clerk userId via clerkMiddleware OR direct Bearer token
const getClerkUserId = async (req) => {
  // 1. Try standard Clerk middleware auth first
  try {
    const auth = getAuth(req);
    if (auth?.userId) {
      req.auth = auth;
      return auth.userId;
    }
  } catch {
    // Fall through to direct Bearer token verification
  }

  // 2. Fallback: verify Authorization: Bearer <token> directly
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) {
    return null;
  }

  const token = header.slice(7).trim();
  if (!token) {
    return null;
  }

  const payload = await verifyToken(token, {
    secretKey: env.CLERK_SECRET_KEY,
  });

  if (!payload?.sub) {
    return null;
  }

  req.auth = { userId: payload.sub, sessionClaims: payload };
  return payload.sub;
};

// Require a valid Clerk session (sets req.auth and req.clerkUserId)
export const requireAuth = async (req, res, next) => {
  try {
    const clerkUserId = await getClerkUserId(req);

    if (!clerkUserId) {
      return next(new ApiError(401, "Authentication required. Please sign in."));
    }

    req.clerkUserId = clerkUserId;
    return next();
  } catch (error) {
    console.error("Auth middleware error:", error.message);
    return next(new ApiError(401, "Invalid or expired authentication token."));
  }
};

// Require a synced, active MongoDB user (sets req.auth, req.clerkUserId, and req.user)
export const requireUser = async (req, res, next) => {
  try {
    const clerkUserId = await getClerkUserId(req);

    if (!clerkUserId) {
      return next(new ApiError(401, "Authentication required. Please sign in."));
    }

    const user = await User.findOne({ clerkId: clerkUserId });

    if (!user) {
      return next(
        new ApiError(401, "User profile not synced yet. Please refresh.")
      );
    }

    if (!user.isActive) {
      return next(new ApiError(403, "Your account has been suspended."));
    }

    req.clerkUserId = clerkUserId;
    req.user = user;
    return next();
  } catch (error) {
    console.error("User middleware error:", error.message);
    return next(new ApiError(401, "Invalid or expired authentication token."));
  }
};

// Require specific role(s) (must run after requireUser)
export const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, "Authentication required."));
    }

    const hasRole = req.user.roles?.some((role) => allowedRoles.includes(role));

    if (!hasRole) {
      return next(
        new ApiError(403, "You do not have permission to perform this action.")
      );
    }

    return next();
  };
};

export const requireAdmin = requireRole("admin");