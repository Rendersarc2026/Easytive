import { createHash } from "node:crypto";
import type { RequestHandler, Response } from "express";
import type { Db } from "../db.js";
import { ApiError } from "./errors.js";

// Same rules as src/lib/auth.ts in the site, which creates these sessions. The
// site ends idle ones after 8 hours (SESSION_IDLE_SECONDS in src/lib/session.ts).
const IDLE_HOURS = 8;
const TOKEN = /^Bearer ([A-Za-z0-9_-]{43})$/;

/**
 * Lets only a signed-in admin through. The site's server sends the session token
 * in the Authorization header; the cookie itself is ignored here, so a request
 * forged by another website, which can only bring cookies, gets nowhere.
 */
export const requireAdmin = (db: Db): RequestHandler => async (req, res, next) => {
  const token = TOKEN.exec(req.get("authorization") ?? "")?.[1];
  const [user] = token
    ? await db.$queryRaw<{ id: string; must_change_password: boolean; access: string }[]>`
        select u.id::text, u.must_change_password, u.access
        from easytive.admin_sessions s
        join easytive.admin_users u on u.id = s.user_id
        where s.token_hash = ${createHash("sha256").update(token).digest()}
          and s.is_active and u.is_active
          and s.expires_at > now()
          and s.last_seen_at > now() - make_interval(hours => ${IDLE_HOURS}::int)
          and not exists (select 1 from easytive.ip_blocks b where b.ip = ${req.ip ?? ""} and b.is_active and b.blocked_until > now())`
    : [];
  if (!user) throw new ApiError(401, "not_signed_in", "Please sign in again.");
  if (user.must_change_password) throw new ApiError(403, "password_change_needed", "Set a new password first.");
  res.locals.adminId = user.id;
  res.locals.adminAccess = user.access;
  next();
};

/** The signed-in admin's id, on routes behind requireAdmin. */
export const adminId = (res: Response): string => res.locals.adminId as string;

const STAFF_STEPS = ["pack", "ship", "deliver", "cash", "undo"];

/**
 * What an account with "staff" access may do: see orders, and move them along.
 * Everything not named here is for owners, including any route added later.
 */
export const staffLimits: RequestHandler = (req, res, next) => {
  if (res.locals.adminAccess === "owner") return next();
  const reading = req.method === "GET" && /^\/orders(\/[0-9a-f-]{36}(\/invoice\.pdf)?)?$/.test(req.path);
  const { action } = (req.body ?? {}) as { action?: unknown };
  const moving = req.method === "POST" && /^\/orders\/[0-9a-f-]{36}\/step$/.test(req.path) && STAFF_STEPS.includes(action as string);
  if (!reading && !moving) throw new ApiError(403, "owner_only", "Only an owner can do this.");
  next();
};
