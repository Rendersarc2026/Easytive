import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

// Razorpay's API, as far as the store uses it: https://razorpay.com/docs/api/

export type ProviderPayment = { id: string; orderId: string | null; amountPaise: number; currency: string; status: string; method: string };

export type PaymentProvider = {
  /** Public: the pop-up needs it. */
  keyId: string;
  createOrder: (order: { amountPaise: number; receipt: string }) => Promise<string>;
  getPayment: (paymentId: string) => Promise<ProviderPayment>;
  listPayments: (providerOrderId: string) => Promise<ProviderPayment[]>;
  capture: (payment: ProviderPayment) => Promise<ProviderPayment>;
  /** Sends all of a payment back, once however often it is asked. The refund's id, or null if it had already been sent back. */
  refund: (paymentId: string) => Promise<string | null>;
  /** Was this return from the pop-up signed by Razorpay, for this order? */
  signedReturn: (providerOrderId: string, paymentId: string, signature: string) => boolean;
  signedWebhook: (body: Buffer, signature: string) => boolean;
};

/** The payment inside an API answer or a webhook. */
export const paymentEntity = z
  .object({ id: z.string().min(1), order_id: z.string().nullish(), amount: z.number().int(), currency: z.string(), status: z.string(), method: z.string().nullish() })
  .transform((p): ProviderPayment => ({ id: p.id, orderId: p.order_id ?? null, amountPaise: p.amount, currency: p.currency, status: p.status, method: p.method ?? "" }));

/** The refund inside a webhook. */
export const refundEntity = z.object({ id: z.string().min(1), payment_id: z.string().min(1), amount: z.number().int() }).transform((r) => ({ id: r.id, paymentId: r.payment_id, amountPaise: r.amount }));

function matches(secret: string, message: string | Buffer, signature: string): boolean {
  const expected = createHmac("sha256", secret).update(message).digest();
  const given = Buffer.from(/^[0-9a-f]{64}$/i.test(signature) ? signature : "", "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

type Keys = { keyId: string; keySecret: string; webhookSecret: string | undefined };

export function razorpay({ keyId, keySecret, webhookSecret }: Keys): PaymentProvider {
  const auth = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;

  async function call(method: "GET" | "POST", path: string, body?: object, headers?: Record<string, string>): Promise<unknown> {
    const res = await fetch(`https://api.razorpay.com/v1${path}`, {
      method,
      headers: { Authorization: auth, ...(body && { "Content-Type": "application/json" }), ...headers },
      ...(body && { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await res.json().catch(() => null)) as { error?: { code?: string; description?: string } } | null;
    if (!res.ok) throw new Error(`Razorpay: ${method} ${path.replace(/\/(pay|order)_\w+/, "/$1_…")} answered ${res.status} ${data?.error?.code ?? ""} ${data?.error?.description ?? ""}`);
    return data;
  }

  const getPayment = async (id: string) => paymentEntity.parse(await call("GET", `/payments/${encodeURIComponent(id)}`));

  return {
    keyId,
    getPayment,
    async createOrder({ amountPaise, receipt }) {
      const order = await call("POST", "/orders", {
        amount: amountPaise,
        currency: "INR",
        receipt,
        // Taken as soon as the bank agrees; one that is late by over 12 minutes is given back.
        payment: { capture: "automatic", capture_options: { automatic_expiry_period: 12, manual_expiry_period: 7_200, refund_speed: "optimum" } },
      });
      return z.object({ id: z.string().min(1) }).parse(order).id;
    },
    async listPayments(providerOrderId) {
      return z.object({ items: z.array(paymentEntity) }).parse(await call("GET", `/orders/${encodeURIComponent(providerOrderId)}/payments`)).items;
    },
    async capture(payment) {
      try {
        return paymentEntity.parse(await call("POST", `/payments/${encodeURIComponent(payment.id)}/capture`, { amount: payment.amountPaise, currency: payment.currency }));
      } catch (err) {
        // Captured by itself a moment earlier is just as good.
        const now = await getPayment(payment.id);
        if (now.status === "captured") return now;
        throw err;
      }
    },
    async refund(paymentId) {
      const path = `/payments/${encodeURIComponent(paymentId)}`;
      try {
        const answer = await call("POST", `${path}/refund`, { speed: "normal" }, { "X-Refund-Idempotency": `refund-${paymentId}` });
        const { id, status } = z.object({ id: z.string().min(1), status: z.string() }).parse(answer);
        if (status === "failed") throw new Error("Razorpay: the refund failed");
        return id;
      } catch (err) {
        // Sent back earlier, for example in their dashboard, is just as good.
        const { refund_status } = z.object({ refund_status: z.string().nullish() }).parse(await call("GET", path));
        if (refund_status === "full") return null;
        throw err;
      }
    },
    signedReturn: (providerOrderId, paymentId, signature) => matches(keySecret, `${providerOrderId}|${paymentId}`, signature),
    signedWebhook: (body, signature) => Boolean(webhookSecret) && matches(webhookSecret!, body, signature),
  };
}
