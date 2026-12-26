import express, { type Express } from "express";
import helmet from "helmet";
import type { Logger } from "pino";
import type { Env } from "./config/env.js";
import type { Db } from "./db.js";
import { requestLogger } from "./logger.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { rateLimiter } from "./middleware/rate-limit.js";
import { healthRoutes } from "./modules/health/health.routes.js";

type Dependencies = { env: Env; db: Db; logger: Logger };

export function createApp({ env, db, logger }: Dependencies): Express {
  const app = express();
  // Only a proxy on this machine (Next.js, later the web server) may say who the visitor is.
  app.set("trust proxy", "loopback");

  app.use(requestLogger(logger));
  // Same two years as the site: browsers keep whichever value they saw last.
  app.use(helmet({ strictTransportSecurity: { maxAge: 63_072_000 } }));
  app.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.use(rateLimiter(env.RATE_LIMIT_PER_MINUTE));
  app.use(express.json({ limit: "100kb" }));

  app.use("/api/v1/health", healthRoutes(db));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
