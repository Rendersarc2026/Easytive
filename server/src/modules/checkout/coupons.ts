import type { Db } from "../../db.js";
import { rupees } from "../../lib/rupees.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { ApiError } from "../../middleware/errors.js";
import type { Tx } from "../orders/holds.js";
import { couponDiscount } from "./totals.js";

const refuse = (message: string) => new ApiError(409, "coupon_refused", message);
export const UNKNOWN_COUPON = "coupon_unknown";

/**
 * What a code takes off this order, or an error saying why not. `email` is
 * null while a guest hasn't typed one; it is checked again when they order.
 * `bag`: its own unpaid order doesn't count as a use, because ordering again replaces it.
 */
export async function applyCoupon(tx: Db | Tx, code: string, subtotalPaise: number, email: string | null, bag: Prisma.CartWhereInput | null = null) {
  const coupon = await tx.coupon.findFirst({ where: { code, isActive: true } });
  const now = new Date();
  if (!coupon || (coupon.startsAt && coupon.startsAt > now) || (coupon.endsAt && coupon.endsAt <= now)) throw new ApiError(409, UNKNOWN_COUPON, "That code isn’t valid.");
  const limit = await limitReached(tx, coupon, email, bag);
  if (limit) throw refuse(limit);
  if (subtotalPaise < coupon.minSubtotalPaise) throw refuse(`Add ${rupees(coupon.minSubtotalPaise - subtotalPaise)} more to use that code.`);
  return { id: coupon.id, code: coupon.code, discountPaise: couponDiscount(coupon, subtotalPaise) };
}

type Limits = { id: string; maxUses: number | null; maxUsesPerEmail: number | null };
export async function limitReached(tx: Db | Tx, { id, maxUses, maxUsesPerEmail }: Limits, email: string | null, bag: Prisma.CartWhereInput | null = null): Promise<string | null> {
  const used = (more: object) => tx.couponRedemption.count({ where: { couponId: id, isActive: true, ...more, ...(bag && { NOT: { order: { status: "pending", cart: bag } } }) } });
  if (maxUses !== null && (await used({})) >= maxUses) return "That code has been used up.";
  if (email && maxUsesPerEmail !== null && (await used({ email })) >= maxUsesPerEmail) return "You have already used that code.";
  return null;
}

/** Counts of uses are only sure while this is held. */
export const lockCoupon = (tx: Tx, code: string) => tx.$queryRaw`select 1 from shop.coupon where code = ${code} for update`;
