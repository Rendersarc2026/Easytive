import express, { type Express } from "express";
import helmet from "helmet";
import type { Logger } from "pino";
import type { Env } from "./config/env.js";
import type { Db } from "./db.js";
import { requestLogger } from "./logger.js";
import { requireAdmin } from "./middleware/admin-session.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { rateLimiter } from "./middleware/rate-limit.js";
import { sameSiteOnly } from "./middleware/same-site.js";
import { readShopper, shopCookies } from "./middleware/shopper.js";
import { accountRoutes, authRoutes } from "./modules/accounts/accounts.routes.js";
import { addressRoutes } from "./modules/addresses/addresses.js";
import { cartRoutes } from "./modules/cart/cart.routes.js";
import { healthRoutes } from "./modules/health/health.routes.js";
import { meRoutes } from "./modules/me/me.js";
import { adminProductRoutes, productRoutes } from "./modules/products/products.routes.js";
import { wishlistRoutes } from "./modules/wishlist/wishlist.js";
import { emailToFiles, type SendEmail } from "./providers/email.js";

type Dependencies = { env: Env; db: Db; logger: Logger; email?: SendEmail };

export function createApp({ env, db, logger, email }: Dependencies): Express {
  // In development the terminal shows each email, so its link can be opened from there.
  const send = email ?? emailToFiles(logger, { print: env.NODE_ENV === "development" ? console.log : undefined });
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
  app.use("/api/v1/products", productRoutes(db));
  app.use("/api/v1/admin", requireAdmin(db), adminProductRoutes(db));

  // Everything below acts for whoever the shop's cookies say is visiting.
  const cookies = shopCookies(env.NODE_ENV === "production");
  const shop = express.Router();
  shop.use(sameSiteOnly(env.SITE_URL), readShopper(db, cookies));
  shop.use("/me", meRoutes(db));
  shop.use("/cart", cartRoutes(db, cookies));
  shop.use("/wishlist", wishlistRoutes(db));
  shop.use("/auth", authRoutes({ db, cookies, send, siteUrl: env.SITE_URL }));
  shop.use("/account", accountRoutes(db));
  shop.use("/addresses", addressRoutes(db));
  app.use("/api/v1", shop);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
