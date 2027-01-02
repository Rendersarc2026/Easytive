import type { Tx } from "./holds.js";

// Messages to customers wait in shop.message_log. Each is saved together with
// the change it is about, so neither happens without the other. messages.ts sends them.

const MINUTE = 60_000;

/** Every kind of message, and how long it waits: long enough for staff to undo a wrong click. */
export const WAITS = {
  confirmed: 0,
  shipped: 5 * MINUTE,
  delivered: 5 * MINUTE,
  cancelled: 5 * MINUTE,
  returned: 5 * MINUTE,
  /** `detail` is the amount, for these two. */
  refunded: 0,
  paid_back: 0,
  cancel_declined: 0,
  return_accepted: 0,
  return_declined: 0,
  link: 0,
};
export type Kind = keyof typeof WAITS;

/** Takes the place of one of the same kind that is still waiting. */
export async function queue(tx: Tx, orderId: string, kind: Exclude<Kind, "refunded" | "paid_back">): Promise<void> {
  await tx.message.updateMany({ where: { orderId, kind, status: "waiting" }, data: { status: "dropped" } });
  await add(tx, orderId, kind);
}

/** Call it once the refund is recorded. `allSent`: nothing more is owed on this order. */
export async function queueRefund(tx: Tx, orderId: string, kind: "refunded" | "paid_back", amount: string, allSent: boolean): Promise<void> {
  // The message about the cancelling hasn't gone yet, and will say the money was sent.
  if (allSent && (await tx.message.count({ where: { orderId, kind: { in: ["cancelled", "returned"] }, status: "waiting" } }))) return;
  await add(tx, orderId, kind, amount);
}

const add = (tx: Tx, orderId: string, kind: Kind, detail = "") => tx.message.create({ data: { orderId, kind, detail, dueAt: new Date(Date.now() + WAITS[kind]) } });
