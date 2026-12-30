import type { Logger } from "pino";
import { z } from "zod";
import type { Db } from "../../db.js";
import { rupees } from "../../lib/rupees.js";
import { ApiError } from "../../middleware/errors.js";
import type { PaymentProvider } from "../../providers/razorpay.js";
import { lockOrder, note, release, type LockedOrder, type Tx } from "./holds.js";

// What staff can do to an order: move it one step on, one step back, or cancel it.
// Being paid is not among them for online orders: only settle.ts decides that.

/** Which status each step may start from. */
const FROM = {
  pack: ["confirmed"],
  ship: ["packed"],
  deliver: ["shipped"],
  cash: ["delivered"],
  undo: ["packed", "shipped", "delivered"],
  cancel: ["confirmed", "packed"],
} satisfies Record<string, string[]>;
type Action = keyof typeof FROM;

export const stepBody = z
  .object({
    action: z.enum(Object.keys(FROM) as [Action, ...Action[]]),
    /** The status the page showed. If the order has moved since, nothing happens. */
    from: z.string().max(20),
    courier: z.string().trim().max(60).default(""),
    trackingNumber: z.string().trim().max(60).default(""),
    cashReceived: z.boolean().optional(),
    reason: z.string().trim().max(300).default(""),
  })
  .superRefine((b, ctx) => {
    if (b.action === "ship" && !b.courier) ctx.addIssue({ code: "custom", path: ["courier"], message: "Say who is delivering it." });
    if (b.action === "cancel" && !b.reason) ctx.addIssue({ code: "custom", path: ["reason"], message: "Give a reason." });
  });
type Step = z.output<typeof stepBody>;

const wrongStep = () => new ApiError(409, "wrong_step", "This order has moved on since the page was opened. Reload it, then try again.");

/** Does one step. Cancelling leaves any money marked as due; sendRefunds then returns it. */
export async function takeStep(db: Db, id: string, step: Step, actorId: string): Promise<void> {
  if (!(await db.order.count({ where: { id, isActive: true } }))) throw new ApiError(404, "not_found", "Order not found.");
  await db.$transaction(
    async (tx) => {
      const order = await lockOrder(tx, id);
      if (order.status !== step.from || !(FROM[step.action] as string[]).includes(order.status)) throw wrongStep();
      await act(tx, order, step, actorId);
    },
    { timeout: 15_000, maxWait: 10_000 },
  );
}

async function act(tx: Tx, order: LockedOrder, step: Step, actorId: string): Promise<void> {
  const change = (data: Parameters<Tx["order"]["update"]>[0]["data"]) => tx.order.update({ where: { id: order.id }, data });
  const say = (type: string, detail = "") => note(tx, order.id, type, detail, actorId);
  const byCash = order.method === "cod";

  switch (step.action) {
    case "pack":
      await change({ status: "packed" });
      return void (await say("packed"));
    case "ship":
      await change({ status: "shipped", courier: step.courier, trackingNumber: step.trackingNumber });
      return void (await say("shipped", [step.courier, step.trackingNumber].filter(Boolean).join(", ")));
    case "deliver": {
      if (byCash && step.cashReceived === undefined) {
        throw new ApiError(400, "validation_failed", "Say whether the cash was received.", [{ path: "body.cashReceived", message: "Say whether the cash was received." }]);
      }
      const paid = byCash && step.cashReceived;
      await change({ status: "delivered", ...(paid && { paymentStatus: "paid" }) });
      await say("delivered");
      if (paid) await say("cash_received", rupees(order.totalPaise));
      return;
    }
    case "cash":
      if (!byCash || order.paymentStatus !== "unpaid") throw wrongStep();
      await change({ paymentStatus: "paid" });
      return void (await say("cash_received", rupees(order.totalPaise)));
    case "undo":
      if (order.status === "packed") await change({ status: "confirmed" });
      else if (order.status === "shipped") await change({ status: "packed", courier: "", trackingNumber: "" });
      else await change({ status: "shipped", ...(byCash && { paymentStatus: "unpaid" }) });
      return void (await say("undone", order.status));
    case "cancel": {
      await release(tx, order, step.reason, { as: "cancelled", actorId });
      const { count } = await tx.payment.updateMany({ where: { orderId: order.id, status: "captured" }, data: { status: "refund_due" } });
      if (count) await change({ paymentStatus: "refund_due" });
    }
  }
}

type Bank = { db: Db; provider: PaymentProvider | null; logger: Logger };

/**
 * Returns every payment of an order that is marked as due. Razorpay is asked
 * outside any transaction and refunds a payment only once, so a repeat is safe.
 * False if any could not be sent; it stays due.
 */
export async function sendRefunds({ db, provider, logger }: Bank, orderId: string, actorId: string): Promise<boolean> {
  const due = await db.payment.findMany({ where: { orderId, status: "refund_due", isActive: true }, orderBy: { id: "asc" } });
  let allSent = true;
  for (const { id, providerPaymentId, amountPaise } of due) {
    try {
      if (!provider || !providerPaymentId) throw new Error("no payment service to refund through");
      const refundId = await provider.refund(providerPaymentId);
      await db.$transaction(async (tx) => {
        const order = await lockOrder(tx, orderId);
        const { count } = await tx.payment.updateMany({ where: { id, status: "refund_due" }, data: { status: "refunded", refundId: refundId ?? "" } });
        if (!count) {
          // Recorded by a second click a moment ago, which may not have learnt the refund's id.
          if (refundId) await tx.payment.updateMany({ where: { id, refundId: "" }, data: { refundId } });
          return;
        }
        const left = await tx.payment.count({ where: { orderId, status: "refund_due" } });
        if (!left && order.paymentStatus === "refund_due") await tx.order.update({ where: { id: orderId }, data: { paymentStatus: "refunded" } });
        await note(tx, orderId, "refunded", rupees(amountPaise), actorId);
      });
    } catch (err) {
      logger.error({ err }, "refund not sent");
      allSent = false;
    }
  }
  return allSent;
}
