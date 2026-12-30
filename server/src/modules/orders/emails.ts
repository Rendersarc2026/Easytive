import type { Logger } from "pino";
import type { Db } from "../../db.js";
import { rupees } from "../../lib/rupees.js";
import type { SendEmail } from "../../providers/email.js";
import { STATES } from "../../shared/states.js";
import { orderCode, STANDING } from "./holds.js";

type Mailer = { send: SendEmail; siteUrl: string; logger: Logger };
const DAY = 86_400_000;
const CLAIM_MS = 10 * 60_000;

/**
 * Sends the confirmation for one order, or for every confirmed order still
 * owed one. Claimed before sending, so two callers never both send. A failure
 * gives the claim up, and one cut off by a restart runs out, so the sweep tries again.
 */
export async function sendConfirmations(db: Db, { send, siteUrl, logger }: Mailer, only?: string): Promise<void> {
  const unclaimed = { emailedAt: null, OR: [{ emailingAt: null }, { emailingAt: { lt: new Date(Date.now() - CLAIM_MS) } }] };
  const owed = await db.order.findMany({
    where: { ...(only && { id: only }), status: { in: STANDING }, ...unclaimed, confirmedAt: { gt: new Date(Date.now() - 3 * DAY) } },
    orderBy: { confirmedAt: "asc" },
    take: 20,
    include: { items: { orderBy: { position: "asc" } } },
  });
  for (const o of owed) {
    const { count } = await db.order.updateMany({ where: { id: o.id, ...unclaimed }, data: { emailingAt: new Date() } });
    if (!count) continue;
    const row = (label: string, paise: number, sign = "") => (paise ? [`${label}: ${sign}${rupees(paise)}`] : []);
    const text = [
      `Hello ${o.fullName},`,
      "",
      `Thank you. We have your order ${orderCode(o.number)}.`,
      "",
      ...o.items.map((i) => `${i.quantity} x ${i.name}, ${i.packName}: ${rupees(i.quantity * i.unitPricePaise)}`),
      "",
      ...row("Discount", o.discountPaise, "-"),
      o.shippingPaise ? `Delivery: ${rupees(o.shippingPaise)}` : "Delivery: free",
      ...row("Cash on delivery fee", o.codFeePaise),
      `Total: ${rupees(o.totalPaise)}, ${o.method === "cod" ? "to pay when it arrives" : "paid"}`,
      "",
      "Delivery to:",
      ...[o.fullName, o.line1, o.line2, `${o.city}, ${STATES[o.stateCode]} ${o.pincode}`].filter(Boolean),
      "",
      "See your order and invoice:",
      `${siteUrl}/order#id=${o.id}&key=${o.accessKey}`,
      "",
      "Anyone with this link can see the order, so please don’t forward it.",
    ].join("\n");
    try {
      await send({ to: o.email, subject: `Your Easytive order ${orderCode(o.number)}`, text });
    } catch (err) {
      logger.error({ err }, "order confirmation not sent");
      await db.order.update({ where: { id: o.id }, data: { emailingAt: null } });
      continue;
    }
    await db.order.update({ where: { id: o.id }, data: { emailedAt: new Date() } });
  }
}
