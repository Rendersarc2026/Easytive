import type { Logger } from "pino";
import type { Db } from "../../db.js";
import type { PaymentProvider, ProviderPayment } from "../../providers/razorpay.js";
import { rupees } from "../../lib/rupees.js";
import { limitReached, lockCoupon } from "../checkout/coupons.js";
import { confirm, lockOrder, lockPacks, note, orderCode, STANDING, takeStock } from "./holds.js";

/** How long an unpaid order's prices can still be paid. */
const LATEST_MS = 24 * 3_600_000;

export type Outcome = "confirmed" | "already" | "refund_due" | "unknown";

/**
 * Records money that Razorpay says it has taken. The only way an online order
 * becomes paid. The browser, the webhook and the sweep all end here, in any
 * order and any number of times; the payment counts once.
 *
 * Only pass a payment that came from Razorpay itself: fetched, or in a signed webhook.
 */
export async function settle(db: Db, payment: ProviderPayment): Promise<Outcome> {
  if (payment.status !== "captured" || !payment.orderId) return "unknown";
  const mine = { provider: "razorpay", providerOrderId: payment.orderId };
  const row = await db.payment.findFirst({ where: mine, orderBy: { id: "asc" }, select: { id: true, orderId: true, amountPaise: true, order: { select: { cartId: true } } } });
  if (!row) return "unknown";

  return db.$transaction(
    async (tx) => {
      // The bag first, as when ordering: no newer order can start from it while this one is settled.
      await tx.$queryRaw`select 1 from shop.cart where id = ${row.order.cartId}::uuid for update`;
      const order = await lockOrder(tx, row.orderId);
      if (await tx.payment.findFirst({ where: { provider: "razorpay", providerPaymentId: payment.id }, select: { id: true } })) return "already";

      /** Money we hold and have no order for. Staff send it back with the button on the order. */
      const refund = async (why: string): Promise<Outcome> => {
        await tx.payment.create({ data: { ...mine, orderId: order.id, providerPaymentId: payment.id, amountPaise: Math.max(1, payment.amountPaise), method: payment.method, status: "refund_due" } });
        if (order.paymentStatus !== "paid") await tx.order.update({ where: { id: order.id }, data: { paymentStatus: "refund_due" } });
        await note(tx, order.id, "refund_due", why);
        return "refund_due";
      };

      if (payment.amountPaise !== row.amountPaise || payment.currency !== "INR") return refund(`Paid ${payment.currency} ${payment.amountPaise / 100}, but the order costs ${rupees(row.amountPaise)}`);
      if (order.paymentStatus === "paid") return refund("Paid a second time");
      if (order.status !== "pending") {
        // Paid after the hold ran out. The order can still stand if everything it was promised is there.
        if (order.status !== "expired" || Date.now() - order.createdAt.getTime() > LATEST_MS) return refund("Paid long after the order had closed");
        // Bought again since, or about to be: sending both would be the same goods twice.
        // Never matched by email, which a guest can type as they like.
        const newer = await tx.order.findFirst({ where: { number: { gt: order.number }, status: { in: ["pending", ...STANDING] }, OR: [{ cartId: order.cartId }, ...(order.customerId ? [{ customerId: order.customerId }] : [])] }, select: { number: true } });
        if (newer) return refund(`Paid after order ${orderCode(newer.number)} had taken its place`);
        await lockPacks(tx, order.items.map((i) => i.variantId));
        const redemption = await tx.couponRedemption.findUnique({ where: { orderId: order.id }, include: { coupon: true } });
        if (redemption) {
          // Its use was given back, and may have been taken by another order since.
          await lockCoupon(tx, redemption.coupon.code);
          if (await limitReached(tx, redemption.coupon, redemption.email)) return refund("Paid after the time was up, and the coupon has since been used");
        }
        if (!(await takeStock(tx, order.items, order.number))) return refund("Paid after the stock was let go, and it has since sold");
        await tx.couponRedemption.updateMany({ where: { orderId: order.id }, data: { isActive: true } });
      }
      await tx.payment.update({ where: { id: row.id }, data: { status: "captured", providerPaymentId: payment.id, method: payment.method } });
      await note(tx, order.id, "paid", payment.method);
      await confirm(tx, order, "paid");
      return "confirmed";
    },
    { timeout: 15_000, maxWait: 10_000 },
  );
}

/** Asks Razorpay what became of an order, and settles anything paid. */
export async function check(db: Db, provider: PaymentProvider, orderId: string): Promise<void> {
  const row = await db.payment.findFirst({ where: { orderId, provider: "razorpay", providerOrderId: { not: null } }, orderBy: { id: "asc" }, select: { providerOrderId: true, amountPaise: true } });
  if (!row) return;
  for (const payment of await provider.listPayments(row.providerOrderId!)) {
    if (payment.orderId === row.providerOrderId) await take(db, provider, payment, row.amountPaise);
  }
}

/** Settles a payment, first collecting it if the bank has agreed but Razorpay hasn't taken it yet. */
export async function take(db: Db, provider: PaymentProvider, payment: ProviderPayment, expectedPaise: number): Promise<Outcome> {
  const agreed = payment.status === "authorized" && payment.amountPaise === expectedPaise && payment.currency === "INR";
  return settle(db, agreed ? await provider.capture(payment) : payment);
}

export function logOutcome(logger: Logger, outcome: Outcome, from: string) {
  if (outcome === "refund_due") logger.warn({ from }, "a payment needs to be refunded, on the order's admin page");
  else if (outcome === "unknown") logger.warn({ from }, "a payment that matches no order");
}
