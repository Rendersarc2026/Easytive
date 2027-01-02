import express, { Router, type Request, type Response } from "express";
import { ipKeyGenerator } from "express-rate-limit";
import type { Logger } from "pino";
import { z } from "zod";
import type { Db } from "../../db.js";
import { TOKEN } from "../../lib/tokens.js";
import { ApiError } from "../../middleware/errors.js";
import { attemptLimiter, byEmail } from "../../middleware/rate-limit.js";
import { customerOf, shopperOf } from "../../middleware/shopper.js";
import { endpoint } from "../../middleware/validate.js";
import type { SendEmail } from "../../providers/email.js";
import { paymentEntity, refundEntity, type PaymentProvider } from "../../providers/razorpay.js";
import { deliveryAddress } from "../addresses/addresses.js";
import { invoicePdf } from "../invoices/pdf.js";
import { note } from "../orders/holds.js";
import { sendMessages } from "../orders/messages.js";
import { askBody, askFor } from "../orders/requests.js";
import { customerOrders, findByEmail, findOrderId, viewOrder } from "../orders/orders.service.js";
import { check, logOutcome, settle, take } from "../orders/settle.js";
import { refundFailed } from "../orders/steps.js";
import { idParams } from "../products/products.schema.js";
import { readSettings } from "../settings/settings.service.js";
import { placeOrder, quote } from "./checkout.service.js";

export type StoreServices = { db: Db; provider: PaymentProvider | null; send: SendEmail; siteUrl: string; logger: Logger };

const MINUTE = 60_000;
const method = z.enum(["razorpay", "cod"]);
/** Typed by hand, so forgiving about capitals, spaces and dashes. Blank means none. */
const couponCode = z.string().max(40).transform((s) => s.toUpperCase().replace(/[^A-Z0-9]/g, ""));
const quoteBody = z.object({ method, couponCode, pincode: z.string().trim().regex(/^([1-9]\d{5})?$/) });
const orderBody = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  address: deliveryAddress,
  saveAddress: z.boolean(),
  method,
  couponCode,
  /** What the page showed. Never what is charged or sent: a different answer here stops the order. */
  expectedTotalPaise: z.number().int().positive(),
  expectedCount: z.number().int().positive(),
  requestId: z.string().regex(/^[0-9a-f]{32}$/),
});
/** As it is on the order, or only its digits. */
const findBody = z.object({ number: z.string().trim().regex(/^(?:ET)?\s?\d{1,9}$/i, "Enter the number from your order email."), email: z.string().trim().toLowerCase().max(254).pipe(z.email()) });
const confirmBody = z.object({ paymentId: z.string().regex(/^pay_\w{1,40}$/), signature: z.string().max(200) });

const orderKey = (req: Request) => {
  const key = req.get("x-order-key") ?? "";
  return TOKEN.test(key) ? key : null;
};
const myOrder = (db: Db, id: string, req: Request, res: Response) => findOrderId(db, id, orderKey(req), shopperOf(res).customer);

export function checkoutRoutes(services: StoreServices): Router {
  const { db, provider, logger } = services;
  const router = Router();
  router.post(
    "/quote",
    // Codes that don't exist only: many phones share one address, and most requests
    // here are just a new total. Past the limit the total still comes, without a coupon.
    attemptLimiter({
      windowMs: 15 * MINUTE,
      limit: 30,
      failuresOnly: true,
      failed: (res) => res.locals.unknownCode === true,
      overLimit: (res) => void (res.locals.tooManyCodes = true),
      key: (req) => ((req.body as { couponCode?: unknown } | undefined)?.couponCode ? ipKeyGenerator(req.ip ?? "") : null),
    }),
    endpoint({ body: quoteBody }, async ({ body }, _req, res) => {
      const { answer, unknownCode } = await quote(db, provider, shopperOf(res), body, res.locals.tooManyCodes === true);
      res.locals.unknownCode = unknownCode;
      res.json(answer);
    }),
  );
  router.post(
    "/",
    // Each order holds stock, so one visitor can't tie up the shop.
    attemptLimiter({ windowMs: 15 * MINUTE, limit: 20 }),
    endpoint({ body: orderBody }, async ({ body }, _req, res) => {
      const placed = await placeOrder({ db, provider, logger }, shopperOf(res), body);
      if (placed.order.status === "confirmed") await sendMessages(db, services, placed.order.id);
      res.status(201).json(placed);
    }),
  );
  return router;
}

export function orderRoutes(services: StoreServices): Router {
  const { db, provider, logger } = services;
  const router = Router();
  const asking = attemptLimiter({ windowMs: 15 * MINUTE, limit: 120 });

  const listQuery = z.object({ before: z.coerce.number().int().positive().max(2_000_000_000).optional() });
  router.get("/", endpoint({ query: listQuery }, async ({ query }, _req, res) => void res.json(await customerOrders(db, customerOf(res).id, query.before))));

  /**
   * "Track my order", for a lost link. The same answer whatever was typed. The
   * sweep sends the email, so the time taken doesn't tell either.
   */
  router.post(
    "/find",
    attemptLimiter({ windowMs: 60 * MINUTE, limit: 20 }),
    attemptLimiter({ windowMs: 60 * MINUTE, limit: 5, key: byEmail }),
    endpoint({ body: findBody }, async ({ body }, _req, res) => {
      await findByEmail(db, Number(body.number.replace(/\D/g, "")), body.email);
      res.status(202).json({ sent: true });
    }),
  );

  router.get("/:id", endpoint({ params: idParams }, async ({ params }, req, res) => void res.json({ order: await viewOrder(db, await myOrder(db, params.id, req, res)) })));

  /** The pop-up's return: proof that a payment happened, which is then looked up. */
  router.post(
    "/:id/confirm",
    asking,
    endpoint({ params: idParams, body: confirmBody }, async ({ params, body }, req, res) => {
      const id = await myOrder(db, params.id, req, res);
      const row = await db.payment.findFirst({ where: { orderId: id, provider: "razorpay" }, orderBy: { id: "asc" }, select: { providerOrderId: true, amountPaise: true } });
      const refused = new ApiError(400, "payment_not_verified", "We couldn’t verify this payment. If money has left your account, contact us with your order number.");
      if (!provider || !row?.providerOrderId || !provider.signedReturn(row.providerOrderId, body.paymentId, body.signature)) throw refused;
      try {
        const payment = await provider.getPayment(body.paymentId);
        if (payment.orderId !== row.providerOrderId) throw refused;
        logOutcome(logger, await take(db, provider, payment, row.amountPaise), "browser");
        await sendMessages(db, services, id);
      } catch (err) {
        if (err instanceof ApiError) throw err;
        // It is signed, so the money is likely in. The page asks again, and the sweep has the last word.
        logger.error({ err }, "payment returned but could not be looked up");
      }
      res.json({ order: await viewOrder(db, id) });
    }),
  );

  /** For a page still waiting: asks Razorpay instead of our own records. */
  router.post(
    "/:id/check",
    asking,
    endpoint({ params: idParams }, async ({ params }, req, res) => {
      const id = await myOrder(db, params.id, req, res);
      const { paymentStatus, status } = await viewOrder(db, id);
      if (provider && paymentStatus === "unpaid" && (status === "pending" || status === "expired")) {
        await check(db, provider, id).catch((err: unknown) => logger.error({ err }, "could not ask about a payment"));
        await sendMessages(db, services, id);
      }
      res.json({ order: await viewOrder(db, id) });
    }),
  );

  /** Asking to cancel or return. Staff decide. */
  router.post(
    "/:id/requests",
    asking,
    endpoint({ params: idParams, body: askBody }, async ({ params, body }, req, res) => {
      const id = await myOrder(db, params.id, req, res);
      await askFor(db, id, body, await readSettings(db));
      res.status(201).json({ order: await viewOrder(db, id) });
    }),
  );

  router.get(
    "/:id/invoice.pdf",
    endpoint({ params: idParams }, async ({ params }, req, res) => {
      const { pdf, fileName } = await invoicePdf(db, await myOrder(db, params.id, req, res));
      res.type("application/pdf").attachment(fileName).send(pdf);
    }),
  );
  return router;
}

const webhookBody = z.object({ event: z.string().max(60), payload: z.object({ payment: z.object({ entity: paymentEntity }).optional(), refund: z.object({ entity: refundEntity }).optional() }) });

/**
 * Razorpay's own messages. Mounted before the JSON parser, because the
 * signature covers the exact bytes sent. Anything but a 2xx makes Razorpay
 * send it again, for a day.
 */
export function webhookRoutes(services: StoreServices): Router {
  const { db, provider, logger } = services;
  const router = Router();
  router.post("/razorpay", express.raw({ type: () => true, limit: "1mb" }), async (req, res) => {
    const body: unknown = req.body;
    if (!provider || !Buffer.isBuffer(body) || !provider.signedWebhook(body, req.get("x-razorpay-signature") ?? "")) throw new ApiError(400, "bad_signature", "Not signed by Razorpay.");
    const id = (req.get("x-razorpay-event-id") ?? "").slice(0, 100);
    if (id && (await db.webhookEvent.findUnique({ where: { id }, select: { id: true } }))) return void res.json({ received: true });

    const parsed = webhookBody.safeParse(JSON.parse(body.toString("utf8")));
    const payment = parsed.data?.payload.payment?.entity;
    const refund = parsed.data?.payload.refund?.entity;
    const event = parsed.data?.event ?? "unreadable";
    if (refund && event === "refund.failed") {
      logger.warn({ ours: await refundFailed(db, refund) }, "a refund failed at the bank");
    } else if (payment && (event === "payment.captured" || event === "order.paid")) {
      logOutcome(logger, await settle(db, payment), "webhook");
      const row = await db.payment.findFirst({ where: { provider: "razorpay", providerPaymentId: payment.id }, select: { orderId: true } });
      if (row) await sendMessages(db, services, row.orderId);
    } else if (payment?.orderId && event === "payment.failed") {
      const row = await db.payment.findFirst({ where: { provider: "razorpay", providerOrderId: payment.orderId }, select: { orderId: true } });
      if (row) await db.$transaction((tx) => note(tx, row.orderId, "payment_failed", payment.method));
    }
    // Noted only once dealt with. Dealing with it twice does no harm.
    if (id) await db.webhookEvent.createMany({ data: [{ id, provider: "razorpay", type: event }], skipDuplicates: true });
    res.json({ received: true });
  });
  return router;
}
