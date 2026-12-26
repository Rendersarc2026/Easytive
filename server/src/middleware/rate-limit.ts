import { rateLimit } from "express-rate-limit";
import { ApiError } from "./errors.js";

/**
 * At most `perMinute` requests per client address. Counted in memory, which is
 * right for the single API process planned; more than one needs a shared store.
 */
export const rateLimiter = (perMinute: number) =>
  rateLimit({
    windowMs: 60_000,
    limit: perMinute,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: () => {
      throw new ApiError(429, "rate_limited", "Too many requests. Please wait a minute and try again.");
    },
  });
