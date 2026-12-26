import { Router, type Request, type Response } from "express";
import { z } from "zod";
import type { Db } from "../../db.js";
import { PASSWORD_MAX, PASSWORD_MIN } from "../../lib/password.js";
import { TOKEN } from "../../lib/tokens.js";
import { attemptLimiter } from "../../middleware/rate-limit.js";
import { customerOf, endSession, sessionToken, shopperOf, startSession, type Customer, type ShopCookies } from "../../middleware/shopper.js";
import { endpoint } from "../../middleware/validate.js";
import type { SendEmail } from "../../providers/email.js";
import { mergeGuestCart } from "../cart/cart.service.js";
import { viewMe } from "../me/me.js";
import { sendLink, setPassword, signIn } from "./accounts.service.js";

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const name = z.string().trim().min(1).max(80);
const emailBody = z.object({ email });
const signInBody = z.object({ email, password: z.string().min(1).max(PASSWORD_MAX) });
const passwordBody = z.object({ token: z.string().regex(TOKEN), password: z.string().min(PASSWORD_MIN).max(PASSWORD_MAX), name: name.optional() });

const MINUTE = 60_000;
const byEmail = (req: Request) => {
  const sent: unknown = (req.body as { email?: unknown } | undefined)?.email;
  return typeof sent === "string" ? sent.trim().toLowerCase() : null;
};

type Dependencies = { db: Db; cookies: ShopCookies; send: SendEmail; siteUrl: string };

export function authRoutes({ db, cookies, send, siteUrl }: Dependencies): Router {
  const router = Router();

  // Counted for sign-up and reset together, so neither can be used to flood an inbox.
  const linkLimits = [attemptLimiter({ windowMs: 60 * MINUTE, limit: 20 }), attemptLimiter({ windowMs: 60 * MINUTE, limit: 5, key: byEmail })];
  for (const [path, purpose] of [["/sign-up", "sign_up"], ["/reset", "reset"]] as const) {
    router.post(
      path,
      ...linkLimits,
      endpoint({ body: emailBody }, async ({ body }, _req, res) => {
        await sendLink(db, { send, siteUrl }, body.email, purpose);
        res.status(202).json({ sent: true });
      }),
    );
  }

  /** Starts a session, brings the guest's bag along, and answers with the new state. */
  async function welcome(res: Response, customer: Customer) {
    const { bagToken } = shopperOf(res);
    if (bagToken) await mergeGuestCart(db, bagToken, customer.id);
    cookies.setSession(res, await startSession(db, customer.id));
    if (bagToken) cookies.clearBag(res);
    res.json(await viewMe(db, { customer, bagToken: null }));
  }

  router.post(
    "/password",
    attemptLimiter({ windowMs: 15 * MINUTE, limit: 30 }),
    endpoint({ body: passwordBody }, async ({ body }, _req, res) => welcome(res, await setPassword(db, body))),
  );
  router.post(
    "/sign-in",
    attemptLimiter({ windowMs: 15 * MINUTE, limit: 30, failuresOnly: true }),
    attemptLimiter({ windowMs: 15 * MINUTE, limit: 20, failuresOnly: true, key: byEmail }),
    endpoint({ body: signInBody }, async ({ body }, _req, res) => welcome(res, await signIn(db, body.email, body.password))),
  );
  router.post(
    "/sign-out",
    endpoint({}, async (_input, req, res) => {
      const token = sessionToken(req, cookies);
      if (token) await endSession(db, token);
      cookies.clearSession(res);
      res.json(await viewMe(db, { customer: null, bagToken: shopperOf(res).bagToken }));
    }),
  );
  return router;
}

export function accountRoutes(db: Db): Router {
  const router = Router();
  router.put(
    "/",
    endpoint({ body: z.object({ name }) }, async ({ body }, _req, res) => {
      const { id, email: address } = customerOf(res);
      await db.customer.update({ where: { id }, data: { name: body.name } });
      res.json({ customer: { email: address, name: body.name } });
    }),
  );
  return router;
}
