import type { Logger } from "pino";
import type { Db } from "../../db.js";
import type { SendEmail } from "../../providers/email.js";
import type { PaymentProvider } from "../../providers/razorpay.js";
import { sendConfirmations } from "./emails.js";
import { lockOrder, release } from "./holds.js";
import { check } from "./settle.js";

// Work that is due whatever visitors do. It is found by looking in the
// database, so anything missed while the API was down is done on its return.

const MINUTE = 60_000;
const DAY = 86_400_000;
/** For a payment finished in the last seconds to reach us the usual way. */
const GRACE_MS = 2 * MINUTE;
/** How long an order is kept waiting for Razorpay to answer before its stock goes back regardless. */
const GIVE_UP_MS = 60 * MINUTE;
const BAG_DAYS = 90;

type Dependencies = { db: Db; provider: PaymentProvider | null; send: SendEmail; siteUrl: string; logger: Logger };

/** Lets go of unpaid orders whose time is up, after asking Razorpay whether they were paid after all. */
export async function expireHolds({ db, provider, logger }: Dependencies, now = Date.now()): Promise<void> {
  const due = await db.order.findMany({ where: { status: "pending", holdExpiresAt: { lt: new Date(now - GRACE_MS) } }, orderBy: { holdExpiresAt: "asc" }, take: 100, select: { id: true, holdExpiresAt: true } });
  for (const { id, holdExpiresAt } of due) {
    try {
      if (provider) await check(db, provider, id);
    } catch (err) {
      logger.error({ err }, "could not ask about a payment");
      if (now - holdExpiresAt!.getTime() < GIVE_UP_MS) continue;
    }
    try {
      await db.$transaction(async (tx) => {
        const order = await lockOrder(tx, id);
        if (order.status === "pending" && order.holdExpiresAt! <= new Date(now)) await release(tx, order, "Not paid in time");
      });
    } catch (err) {
      // One bad order must not keep the rest waiting.
      logger.error({ err }, "could not let an order go");
    }
  }
}

/** Closes guest bags nobody can reach any more (their cookie has run out) and links past their time. */
export async function tidy(db: Db, now = Date.now()): Promise<void> {
  const old = new Date(now - BAG_DAYS * DAY);
  await db.cart.updateMany({
    where: { customerId: null, isActive: true, updatedAt: { lt: old }, items: { none: { updatedAt: { gte: old } } }, orders: { none: { status: "pending" } } },
    data: { isActive: false },
  });
  await db.emailLink.updateMany({ where: { isActive: true, expiresAt: { lt: new Date(now) } }, data: { isActive: false } });
}

/** Runs all of it every half minute, one round at a time. Stopping waits for the round in progress. */
export function startSweeping(deps: Dependencies): () => Promise<void> {
  let current: Promise<void> | null = null;
  let tidied = 0;
  const round = async () => {
    try {
      await expireHolds(deps);
      await sendConfirmations(deps.db, deps);
      if (Date.now() - tidied > DAY / 24) {
        await tidy(deps.db);
        tidied = Date.now();
      }
    } catch (err) {
      deps.logger.error({ err }, "sweep failed");
    }
  };
  const start = () => void (current ??= round().finally(() => (current = null)));
  const timer = setInterval(start, MINUTE / 2);
  start();
  return async () => {
    clearInterval(timer);
    await current;
  };
}
