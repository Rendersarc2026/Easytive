import express, { type Express } from "express";
import helmet from "helmet";
import type { Logger } from "pino";
import type { Env } from "./config/env.js";
import type { Db } from "./db.js";
import { requestLogger } from "./logger.js";
import { requireAdmin, staffLimits } from "./middleware/admin-session.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { rateLimiter } from "./middleware/rate-limit.js";
import { sameSiteOnly } from "./middleware/same-site.js";
import { readShopper, shopCookies } from "./middleware/shopper.js";
import { accountRoutes, authRoutes } from "./modules/accounts/accounts.routes.js";
import { addressRoutes } from "./modules/addresses/addresses.js";
import { cartRoutes } from "./modules/cart/cart.routes.js";
import { adminCouponRoutes } from "./modules/checkout/coupons.admin.js";
import { checkoutRoutes, orderRoutes, webhookRoutes, type StoreServices } from "./modules/checkout/checkout.routes.js";
import { customerRoutes } from "./modules/customers/customers.admin.js";
import { healthRoutes } from "./modules/health/health.routes.js";
import { meRoutes } from "./modules/me/me.js";
import { adminOrderRoutes } from "./modules/orders/orders.admin.js";
import { adminProductRoutes, catalogueRoutes, productRoutes } from "./modules/products/products.routes.js";
import { reportRoutes } from "./modules/reports/reports.js";
import { wishlistRoutes } from "./modules/wishlist/wishlist.js";
import { emailToFiles, type SendEmail } from "./providers/email.js";
import { razorpay, type PaymentProvider } from "./providers/razorpay.js";

type Dependencies = { env: Env; db: Db; logger: Logger; email?: SendEmail; provider?: PaymentProvider };

/** What the routes and the sweep share. Tests pass their own email and payment service. */
export function storeServices({ env, db, logger, email, provider }: Dependencies): StoreServices {
  const { RAZORPAY_KEY_ID: keyId, RAZORPAY_KEY_SECRET: keySecret, RAZORPAY_WEBHOOK_SECRET: webhookSecret } = env;
  return {
    db,
    logger,
    siteUrl: env.SITE_URL,
    // In development the terminal shows each email, so its link can be opened from there.
    send: email ?? emailToFiles(logger, { print: env.NODE_ENV === "development" ? console.log : undefined }),
    provider: provider ?? (keyId && keySecret ? razorpay({ keyId, keySecret, webhookSecret }) : null),
  };
}

export function createApp(env: Env, services: StoreServices): Express {
  const { db, logger, send } = services;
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
  // Before the JSON parser: its signature covers the bytes as sent.
  app.use("/api/v1/webhooks", webhookRoutes(services));
  app.use(express.json({ limit: "100kb" }));

  app.use("/api/v1/health", healthRoutes(db));
  app.use("/api/v1/products", productRoutes(db));
  app.use("/api/v1", catalogueRoutes(db));
  app.use("/api/v1/admin", requireAdmin(db), staffLimits, adminProductRoutes(db), adminOrderRoutes(services), adminCouponRoutes(db), customerRoutes(db), reportRoutes(db));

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
  shop.use("/checkout", checkoutRoutes(services));
  shop.use("/orders", orderRoutes(services));
  app.use("/api/v1", shop);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
