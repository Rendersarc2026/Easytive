import { Router } from "express";
import { z } from "zod";
import type { Db } from "../../db.js";
import { ApiError } from "../../middleware/errors.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { endpoint, pageQuery } from "../../middleware/validate.js";
import { pageOf, skipped, type Asked } from "../../shared/pages.js";
import { STANDING } from "../orders/holds.js";
import { idParams } from "../products/products.schema.js";

const MOST_PAISE = 10_000_000;
const uses = z.number().int().min(1).max(1_000_000).nullable();
const when = z.iso.datetime().transform((s) => new Date(s)).nullable();
const rules = {
  kind: z.enum(["percent", "fixed"]),
  /** A percentage, or paise. */
  value: z.number().int().min(1).max(MOST_PAISE),
  minSubtotalPaise: z.number().int().min(0).max(MOST_PAISE),
  maxDiscountPaise: z.number().int().min(1).max(MOST_PAISE).nullable(),
  startsAt: when,
  endsAt: when,
  maxUses: uses,
  maxUsesPerEmail: uses,
  isActive: z.boolean(),
};
type Rules = z.output<z.ZodObject<typeof rules>>;
const sensible = (c: Rules, ctx: z.RefinementCtx) => {
  const wrong = (path: keyof Rules, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
  if (c.kind === "percent" && c.value > 100) wrong("value", "A percentage is 100 at most.");
  if (c.kind === "fixed" && c.maxDiscountPaise !== null) wrong("maxDiscountPaise", "Only for a percentage.");
  if (c.startsAt && c.endsAt && c.endsAt <= c.startsAt) wrong("endsAt", "It must end after it starts.");
};
const newCoupon = z.object({ code: z.string().regex(/^[A-Z0-9]{3,24}$/), ...rules }).superRefine(sensible);
const changedCoupon = z.object(rules).superRefine(sensible);

const omit = { createdAt: true, updatedAt: true } as const;
type Row = Prisma.CouponGetPayload<{ omit: typeof omit }>;

/** Adds what each has been used for. Orders cancelled or never paid don't count. */
async function withUses(db: Db, coupons: Row[]) {
  const used = await db.$queryRaw<{ id: string; uses: number; given: number }[]>`
      select r.coupon_id::text as id, count(*)::int as uses, sum(o.discount_paise)::float8 as given
      from shop.coupon_redemption r join shop."order" o on o.id = r.order_id
      where r.is_active and o.is_active and o.status = any(${STANDING}) and r.coupon_id = any(${coupons.map((c) => c.id)}::uuid[])
      group by r.coupon_id`;
  const totals = new Map(used.map((u) => [u.id, u]));
  return coupons.map((c) => ({ ...c, uses: totals.get(c.id)?.uses ?? 0, givenPaise: totals.get(c.id)?.given ?? 0 }));
}

/** Coupons on or off, those that are on first, a page at a time. */
async function listCoupons(db: Db, asked: Asked) {
  const page = pageOf(await db.coupon.count(), asked);
  const rows = await db.coupon.findMany({ orderBy: [{ isActive: "desc" }, { createdAt: "desc" }, { id: "desc" }], skip: skipped(page), take: page.size, omit });
  return { coupons: await withUses(db, rows), ...page };
}

async function getCoupon(db: Db, id: string) {
  const row = await db.coupon.findUnique({ where: { id }, omit });
  if (!row) throw new ApiError(404, "not_found", "Coupon not found.");
  return (await withUses(db, [row]))[0]!;
}

/** Mounted behind requireAdmin. A coupon is switched off, never removed, and its code is never given out again. */
export function adminCouponRoutes(db: Db): Router {
  const router = Router();
  router.get("/coupons", endpoint({ query: pageQuery }, async ({ query }, _req, res) => void res.json(await listCoupons(db, query))));
  router.get("/coupons/:id", endpoint({ params: idParams }, async ({ params }, _req, res) => void res.json({ coupon: await getCoupon(db, params.id) })));
  router.post(
    "/coupons",
    endpoint({ body: newCoupon }, async ({ body }, _req, res) => {
      const { count } = await db.coupon.createMany({ data: body, skipDuplicates: true });
      if (!count) throw new ApiError(409, "code_taken", "That code has been used before.");
      const { id } = await db.coupon.findUniqueOrThrow({ where: { code: body.code }, select: { id: true } });
      res.status(201).json({ coupon: await getCoupon(db, id) });
    }),
  );
  router.put(
    "/coupons/:id",
    endpoint({ params: idParams, body: changedCoupon }, async ({ params: { id }, body }, _req, res) => {
      const { count } = await db.coupon.updateMany({ where: { id }, data: body });
      if (!count) throw new ApiError(404, "not_found", "Coupon not found.");
      res.json({ coupon: await getCoupon(db, id) });
    }),
  );
  router.put(
    "/coupons/:id/on",
    endpoint({ params: idParams, body: z.object({ isActive: z.boolean() }) }, async ({ params: { id }, body }, _req, res) => {
      const { count } = await db.coupon.updateMany({ where: { id }, data: body });
      if (!count) throw new ApiError(404, "not_found", "Coupon not found.");
      res.status(204).end();
    }),
  );
  return router;
}
