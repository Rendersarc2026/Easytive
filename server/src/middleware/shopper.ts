import type { CookieOptions, Request, RequestHandler, Response } from "express";
import type { Db } from "../db.js";
import { hashToken, newToken, TOKEN } from "../lib/tokens.js";
import { ApiError } from "./errors.js";

// Who is shopping: the signed-in customer, or a guest known only by their bag.

const DAY = 86_400_000;
const IDLE_DAYS = 30;
const SESSION_DAYS = 180;
const BAG_DAYS = 90;

export type Customer = { id: string; email: string; name: string };
export type Shopper = { customer: Customer | null; bagToken: string | null };

/** Cookie names and options. __Host- ties a cookie to this exact host, and needs https. */
export function shopCookies(production: boolean) {
  const prefix = production ? "__Host-" : "";
  const options: CookieOptions = { httpOnly: true, sameSite: "lax", secure: production, path: "/" };
  const names = { session: `${prefix}easytive_customer`, bag: `${prefix}easytive_bag` };
  return {
    names,
    setSession: (res: Response, token: string) => res.cookie(names.session, token, { ...options, maxAge: SESSION_DAYS * DAY }),
    setBag: (res: Response, token: string) => res.cookie(names.bag, token, { ...options, maxAge: BAG_DAYS * DAY }),
    clearSession: (res: Response) => res.clearCookie(names.session, options),
    clearBag: (res: Response) => res.clearCookie(names.bag, options),
  };
}
export type ShopCookies = ReturnType<typeof shopCookies>;

function cookie(req: Request, name: string): string | null {
  const pair = (req.get("cookie") ?? "").split(/;\s*/).find((c) => c.startsWith(`${name}=`));
  const value = pair?.slice(name.length + 1);
  return value && TOKEN.test(value) ? value : null;
}

export const sessionToken = (req: Request, cookies: ShopCookies) => cookie(req, cookies.names.session);

/** Looks up the shopper for every route behind it. */
export const readShopper = (db: Db, cookies: ShopCookies): RequestHandler => async (req, res, next) => {
  const token = sessionToken(req, cookies);
  let customer: Customer | null = null;
  if (token) {
    const now = Date.now();
    const session = await db.customerSession.findFirst({
      where: { tokenHash: hashToken(token), isActive: true, expiresAt: { gt: new Date(now) }, lastSeenAt: { gt: new Date(now - IDLE_DAYS * DAY) }, customer: { isActive: true } },
      select: { tokenHash: true, lastSeenAt: true, customer: { select: { id: true, email: true, name: true } } },
    });
    if (session) {
      customer = session.customer;
      // Once an hour is enough to know it is in use.
      if (now - session.lastSeenAt.getTime() > 3_600_000) await db.customerSession.update({ where: { tokenHash: session.tokenHash }, data: { lastSeenAt: new Date(now) } });
    }
  }
  res.locals.shopper = { customer, bagToken: cookie(req, cookies.names.bag) } satisfies Shopper;
  next();
};

export const shopperOf = (res: Response): Shopper => res.locals.shopper as Shopper;

export function customerOf(res: Response): Customer {
  const { customer } = shopperOf(res);
  if (!customer) throw new ApiError(401, "not_signed_in", "Please sign in first.");
  return customer;
}

export async function startSession(db: Db, customerId: string): Promise<string> {
  const token = newToken();
  await db.customerSession.create({ data: { tokenHash: hashToken(token), customerId, expiresAt: new Date(Date.now() + SESSION_DAYS * DAY) } });
  return token;
}

export const endSession = (db: Db, token: string) => db.customerSession.updateMany({ where: { tokenHash: hashToken(token) }, data: { isActive: false } });
