import app from "./app.js";
import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";

// Cache the DB connection across warm serverless invocations on Vercel
let dbPromise = null;

async function ensureDB() {
  if (!dbPromise) {
    dbPromise = connectDB()
      .then(() => {
        console.log("MongoDB connected successfully");
      })
      .catch((error) => {
        dbPromise = null; // allow retry on next request if connection fails
        throw error;
      });
  }
  return dbPromise;
}

// Local development server (skipped on Vercel)
if (!process.env.VERCEL && env.NODE_ENV !== "production") {
  ensureDB()
    .then(() => {
      const server = app.listen(env.PORT, () => {
        console.log(`ReCart API running on http://localhost:${env.PORT}`);
        console.log(`Environment: ${env.NODE_ENV}`);
      });

      server.on("error", (error) => {
        console.error("Server startup failed:", error.message);
        process.exit(1);
      });
    })
    .catch((error) => {
      console.error("Backend startup failed:", error.message);
      process.exit(1);
    });
}

// Vercel serverless entry point
export default async function handler(req, res) {
  await ensureDB();
  return app(req, res);
}