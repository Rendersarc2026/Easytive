// What an order costs. Whole paise throughout, and nothing here reads the
// database, so every rule can be tested on its own.

export type Method = "razorpay" | "cod";
export type CouponRule = { kind: string; value: number; minSubtotalPaise: number; maxDiscountPaise: number | null };

/** The least Razorpay takes. */
const ONE_RUPEE = 100;

/** `value` is a percentage or paise, by `kind`. */
export function couponDiscount(coupon: CouponRule, subtotalPaise: number): number {
  if (subtotalPaise < coupon.minSubtotalPaise) return 0;
  const off = coupon.kind === "percent" ? Math.floor((subtotalPaise * coupon.value) / 100) : coupon.value;
  return Math.max(0, Math.min(off, coupon.maxDiscountPaise ?? off, subtotalPaise - ONE_RUPEE));
}

type Input = { subtotalPaise: number; discountPaise: number; method: Method; delivery: { freeFromPaise: number; chargePaise: number }; cod: { feePaise: number } };
export type Totals = { subtotalPaise: number; discountPaise: number; shippingPaise: number; codFeePaise: number; totalPaise: number };

/** Free delivery is judged before the coupon, because that is what the bag promised. */
export function totals({ subtotalPaise, discountPaise, method, delivery, cod }: Input): Totals {
  const shippingPaise = subtotalPaise >= delivery.freeFromPaise ? 0 : delivery.chargePaise;
  const codFeePaise = method === "cod" ? cod.feePaise : 0;
  return { subtotalPaise, discountPaise, shippingPaise, codFeePaise, totalPaise: subtotalPaise - discountPaise + shippingPaise + codFeePaise };
}

/** Splits a discount in proportion to the lines. Paise left by rounding go to the largest remainders, so the parts add up. */
export function shareDiscount(amounts: number[], discount: number): number[] {
  const total = BigInt(amounts.reduce((a, b) => a + b, 0));
  if (!discount || !total) return amounts.map(() => 0);
  // BigInt: amount × discount can pass what a number holds exactly.
  const exact = amounts.map((a) => BigInt(a) * BigInt(discount));
  const shares = exact.map((e) => Number(e / total));
  let left = discount - shares.reduce((a, b) => a + b, 0);
  const byRemainder = exact.map((e, i) => ({ i, rest: e % total })).sort((a, b) => (a.rest === b.rest ? a.i - b.i : a.rest > b.rest ? -1 : 1));
  for (const { i } of byRemainder) {
    if (left-- <= 0) break;
    shares[i]! += 1;
  }
  return shares;
}
