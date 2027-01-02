import type { Request, Response } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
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

type Attempts = { windowMs: number; limit: number; /** Count only answers of 400 and up, or those `failed` picks out. */ failuresOnly?: boolean; failed?: (res: Response) => boolean; /** Default: a 429. Otherwise the request goes on, marked by this. */ overLimit?: (res: Response) => void; /** Default: the client's address. Null is not counted. */ key?: (req: Request) => string | null };

/** For routes worth guessing at: signing in, links by email. In memory too, so a restart forgives. */
export const attemptLimiter = ({ windowMs, limit, failuresOnly = false, failed = (res) => res.statusCode >= 400, overLimit, key = (req) => ipKeyGenerator(req.ip ?? "") }: Attempts) =>
  rateLimit({
    windowMs,
    limit,
    skipSuccessfulRequests: failuresOnly,
    requestWasSuccessful: (_req, res) => !failed(res),
    standardHeaders: false,
    legacyHeaders: false,
    skip: (req) => key(req) === null,
    keyGenerator: (req) => key(req) ?? "",
    handler: (_req, res, next) => {
      if (overLimit) {
        overLimit(res);
        return next();
      }
      throw new ApiError(429, "too_many_attempts", "Too many attempts. Please wait a while and try again.");
    },
  });

/** A key for attemptLimiter: the email address typed, so nobody's inbox can be flooded from many places. */
export const byEmail = (req: Request): string | null => {
  const sent: unknown = (req.body as { email?: unknown } | undefined)?.email;
  return typeof sent === "string" ? sent.trim().toLowerCase() : null;
};
