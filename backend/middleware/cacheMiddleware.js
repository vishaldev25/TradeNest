import {
  createCacheKey,
  getCache,
  setCache,
  invalidateCatalogCache,
} from "../utils/cache.js";

// Cache only anonymous public GET requests
export const cachePublicGet = (resource, ttlSeconds = 30) => {
  return async (req, res, next) => {
    if (
      req.method !== "GET" ||
      req.path !== "/" ||
      req.get("authorization") ||
      req.get("cookie") ||
      req.originalUrl.length > 1000
    ) {
      return next();
    }

    if (req.get("cache-control")?.includes("no-cache")) {
      return next();
    }

    const key = await createCacheKey(resource, req.originalUrl);

    // Redis not available
    if (!key) {
      res.set("X-Cache", "BYPASS");
      return next();
    }

    // Read cached response
    const cached = await getCache(key);

    if (cached && cached.body?.success === true) {
      res.set("X-Cache", "HIT");
      return res.status(200).json(cached.body);
    }

    res.set("X-Cache", "MISS");

    const originalJson = res.json.bind(res);

    // Cache successful JSON responses without breaking res return chain
    res.json = (body) => {
      if (
        res.statusCode === 200 &&
        body?.success === true &&
        !res.getHeader("Set-Cookie") &&
        !String(res.getHeader("Cache-Control") || "").match(
          /private|no-store/i
        )
      ) {
        try {
          const size = Buffer.byteLength(JSON.stringify(body), "utf8");
          if (size <= 256 * 1024) {
            setCache(key, { body }, ttlSeconds).catch((error) => {
              console.warn("Response caching failed:", error.name);
            });
          }
        } catch (error) {
          console.warn("Response caching failed:", error.name);
        }
      }

      return originalJson(body);
    };

    return next();
  };
};

// Invalidate cache after successful writes
export const invalidateOnMutation = (req, res, next) => {
  const writeMethods = ["POST", "PUT", "PATCH", "DELETE"];

  if (!writeMethods.includes(req.method)) {
    return next();
  }

  // Routes that may affect public catalog data
  const affectedRoute =
    /^\/(products|categories|orders|offers|admin|reviews|users)(\/|$)/i;

  if (!affectedRoute.test(req.path)) {
    return next();
  }

  const originalJson = res.json.bind(res);

  res.json = (body) => {
    if (
      res.statusCode >= 200 &&
      res.statusCode < 300 &&
      body?.success !== false
    ) {
      invalidateCatalogCache().catch((error) => {
        console.warn("Cache invalidation failed:", error.name);
      });
    }

    return originalJson(body);
  };

  return next();
};