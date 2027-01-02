import type { Logger } from "pino";
import type { Db } from "../../db.js";
import { ApiError } from "../../middleware/errors.js";
import type { Email, SendEmail } from "../../providers/email.js";
import { readSettings } from "../settings/settings.service.js";
import { emailParts, isKind, stillTrue, writeEmail } from "./emails.js";
import { lockOrder } from "./holds.js";

type Mailer = { send: SendEmail; siteUrl: string; logger: Logger };
const MINUTE = 60_000;
/** One that began longer ago than this was cut off by a restart. */
const CLAIM_MS = 10 * MINUTE;
/** After each failure, the wait before the next try. Then it is given up, and the admin shows it. */
const RETRY_MINUTES = [1, 5, 30, 120, 720];

const due = (now = Date.now()) => ({
  isActive: true,
  channel: "email",
  OR: [
    { status: "waiting", dueAt: { lte: new Date(now) } },
    { status: "sending", claimedAt: { lt: new Date(now - CLAIM_MS) } },
  ],
});

/** Sends what is due, for one order or for all. Claimed first, so two callers never both send. */
export async function sendMessages(db: Db, { send, siteUrl, logger }: Mailer, only?: string): Promise<void> {
  const owed = await db.message.findMany({ where: { ...due(), ...(only && { orderId: only }) }, orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }, { id: "asc" }], take: 50, select: { id: true, orderId: true } });
  for (const { id, orderId } of owed) {
    const claimed = await claim(db, id, orderId, siteUrl);
    if (!claimed) continue;
    try {
      await send(claimed.email);
    } catch (err) {
      logger.error({ err }, "email about an order not sent");
      const wait = RETRY_MINUTES[claimed.tries - 1];
      await db.message.update({ where: { id }, data: wait ? { status: "waiting", dueAt: new Date(Date.now() + wait * MINUTE) } : { status: "failed" } });
      continue;
    }
    await db.message.update({ where: { id }, data: { status: "sent", sentAt: new Date() } });
  }
}

/** With the order locked, so a step or refund is either in the email or comes after it. */
const claim = (db: Db, id: string, orderId: string, siteUrl: string): Promise<{ email: Email; tries: number } | null> =>
  db.$transaction(async (tx) => {
    await lockOrder(tx, orderId);
    const { count } = await tx.message.updateMany({ where: { id, ...due() }, data: { status: "sending", claimedAt: new Date(), tries: { increment: 1 } } });
    if (!count) return null;
    const { kind, detail, tries, order } = await tx.message.findUniqueOrThrow({ where: { id }, include: { order: { include: emailParts } } });
    if (!isKind(kind) || !stillTrue(kind, order)) {
      await tx.message.update({ where: { id }, data: { status: "dropped" } });
      return null;
    }
    return { email: writeEmail(kind, { order, detail, settings: await readSettings(tx) }, siteUrl), tries };
  });

/** Whether staff can send it again: it went out or was given up, and is still right. */
export const canResend = (m: { status: string; kind: string }, order: { status: string }) => (m.status === "sent" || m.status === "failed") && stillTrue(m.kind, order);

export async function resend(db: Db, mailer: Mailer, orderId: string, id: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const message = await tx.message.findFirst({ where: { id, orderId, isActive: true } });
    if (!message) throw new ApiError(404, "not_found", "Message not found.");
    const order = await lockOrder(tx, orderId);
    const { count } = canResend(message, order) ? await tx.message.updateMany({ where: { id, status: message.status }, data: { status: "waiting", dueAt: new Date(), tries: 0 } }) : { count: 0 };
    if (!count) throw new ApiError(409, "wrong_step", "This message can’t be sent again: the order has moved on.");
  });
  await sendMessages(db, mailer, orderId);
}
