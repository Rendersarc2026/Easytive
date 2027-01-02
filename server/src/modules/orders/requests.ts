import { z } from "zod";
import type { Db } from "../../db.js";
import { ApiError } from "../../middleware/errors.js";
import type { Settings } from "../settings/settings.service.js";
import { lockOrder, note, type Tx } from "./holds.js";
import { queue } from "./queue.js";

// What customers can ask for after ordering: to cancel, or to return. Asking
// changes nothing by itself. Staff answer, and steps.ts does the rest.

const DAY = 86_400_000;
export const KINDS = ["cancel", "return"] as const;
type Kind = (typeof KINDS)[number];

export const askBody = z.object({ kind: z.enum(KINDS), reason: z.string().trim().min(1, "Tell us why.").max(500) });
export const answerBody = z.object({ accept: z.boolean(), answer: z.string().trim().min(1, "Write an answer.").max(500) });

type Asked = { status: string; deliveredAt: Date | null; requests: { kind: string }[] };

/** What this order's customer can still ask for. Each only once. */
export function whatCanBeAsked({ status, deliveredAt, requests }: Asked, { returns }: Settings, now = Date.now()) {
  const asked = (kind: Kind) => requests.some((r) => r.kind === kind);
  const until = status === "delivered" && deliveredAt && returns.days > 0 ? new Date(deliveredAt.getTime() + returns.days * DAY) : null;
  return {
    cancel: (status === "confirmed" || status === "packed") && !asked("cancel"),
    returnUntil: until && until.getTime() > now && !asked("return") ? until : null,
    openedAccepted: returns.openedAccepted,
    customerPaysReturn: returns.customerPaysReturn,
  };
}

/** Only for an order the visitor has been shown to own. */
export async function askFor(db: Db, orderId: string, { kind, reason }: z.output<typeof askBody>, settings: Settings): Promise<void> {
  await db.$transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    const requests = await tx.orderRequest.findMany({ where: { orderId }, select: { kind: true } });
    const can = whatCanBeAsked({ ...order, requests }, settings);
    if (!(kind === "cancel" ? can.cancel : can.returnUntil)) throw new ApiError(409, "not_possible", "This can’t be asked for now. Reload the page to see where your order is, or contact us.");
    await tx.orderRequest.create({ data: { orderId, kind, reason } });
    await note(tx, orderId, `asked_${kind}`, reason);
  });
}

/** The answer when an order left before staff had seen its cancel request. */
export const ALREADY_SHIPPED = "It had already been handed to the courier.";

/** Closes an open request, if there is one. */
export const settleRequest = (tx: Tx, orderId: string, kind: Kind, status: "accepted" | "declined", answer: string, actorId: string) =>
  tx.orderRequest.updateMany({ where: { orderId, kind, status: "open" }, data: { status, answer, actorId, answeredAt: new Date() } });

/**
 * Staff answer the open request. A cancel request is accepted by cancelling the
 * order, so here it can only be declined. Accepting a return tells the customer
 * how to send it; the money goes back once it has arrived.
 */
export async function answerRequest(db: Db, orderId: string, { accept, answer }: z.output<typeof answerBody>, actorId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    const open = await tx.orderRequest.findFirst({ where: { orderId, status: "open" }, orderBy: { createdAt: "desc" } });
    if (!open || (accept && (open.kind !== "return" || order.status !== "delivered"))) throw new ApiError(409, "wrong_step", "This request has already been answered, or the order has moved on.");
    const status = accept ? "accepted" : "declined";
    await settleRequest(tx, orderId, open.kind as Kind, status, answer, actorId);
    await note(tx, orderId, `${open.kind}_${status}`, answer, actorId);
    await queue(tx, orderId, accept ? "return_accepted" : open.kind === "cancel" ? "cancel_declined" : "return_declined");
  });
}
