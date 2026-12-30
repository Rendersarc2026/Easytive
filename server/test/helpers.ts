import { createHash, randomBytes, randomUUID } from "node:crypto";
import request from "supertest";
import { createApp, storeServices } from "../src/app.js";
import { parseEnv } from "../src/config/env.js";
import { createDb, type Db } from "../src/db.js";
import { createLogger } from "../src/logger.js";
import { razorpay, type PaymentProvider, type ProviderPayment } from "../src/providers/razorpay.js";

export const env = parseEnv({ ...process.env, RATE_LIMIT_PER_MINUTE: "10000" });
export const db = createDb(env.DATABASE_URL);
/** Every email the app "sent". */
export const outbox: { to: string; subject: string; text: string }[] = [];

// ---- A stand-in for Razorpay ------------------------------------------------------
// Its signatures are checked by the real code; only the network is replaced.

export const KEY_SECRET = "key-secret-for-tests";
export const WEBHOOK_SECRET = "webhook-secret-for-tests";
export const bank = {
  payments: new Map<string, ProviderPayment>(),
  orders: new Map<string, number>(),
  refunded: new Map<string, number>(),
  down: false,
  /** A shopper pays. By default the full amount of that order, collected. */
  pay(orderId: string, over: Partial<ProviderPayment> = {}): ProviderPayment {
    const payment = { id: `pay_${randomBytes(7).toString("hex")}`, orderId, amountPaise: this.orders.get(orderId) ?? 0, currency: "INR", status: "captured", method: "upi", ...over };
    this.payments.set(payment.id, payment);
    return payment;
  },
};
const online = <T>(value: T): Promise<T> => (bank.down ? Promise.reject(new Error("Razorpay is down")) : Promise.resolve(value));
const provider: PaymentProvider = {
  ...razorpay({ keyId: "rzp_test_tests", keySecret: KEY_SECRET, webhookSecret: WEBHOOK_SECRET }),
  createOrder: async ({ amountPaise }) => {
    await online(null);
    const id = `order_${randomBytes(7).toString("hex")}`;
    bank.orders.set(id, amountPaise);
    return id;
  },
  getPayment: (id) => online(bank.payments.get(id)!),
  listPayments: (orderId) => online([...bank.payments.values()].filter((p) => p.orderId === orderId)),
  capture: async (payment) => {
    await online(null);
    const captured = { ...payment, status: "captured" };
    bank.payments.set(payment.id, captured);
    return captured;
  },
  refund: async (id) => {
    await online(null);
    if (bank.refunded.has(id)) return null;
    bank.refunded.set(id, bank.payments.get(id)!.amountPaise);
    return `rfnd_${id}`;
  },
};

export const services = storeServices({ env, db, logger: createLogger("silent"), email: async (message) => void outbox.push(message), provider });
export const app = createApp(env, services);

type SessionOptions = { mustChangePassword?: boolean; userActive?: boolean; sessionActive?: boolean; expired?: boolean; idleHours?: number; access?: "owner" | "staff" };

/** A real admin account and session, made the way src/lib/auth.ts makes them. */
export async function adminSession(o: SessionOptions = {}, database: Db = db): Promise<{ token: string; userId: string }> {
  const token = randomBytes(32).toString("base64url");
  const hash = createHash("sha256").update(token).digest();
  const [user] = await database.$queryRaw<{ id: string }[]>`
    insert into easytive.admin_users (email, password_hash, must_change_password, is_active, access)
    values (${`${randomUUID()}@test.local`}, 'x', ${o.mustChangePassword ?? false}, ${o.userActive ?? true}, ${o.access ?? "owner"}) returning id::text`;
  await database.$executeRaw`
    insert into easytive.admin_sessions (token_hash, user_id, expires_at, last_seen_at, is_active)
    values (${hash}, ${user!.id}::uuid, now() + make_interval(hours => ${o.expired ? -1 : 24}),
            now() - make_interval(hours => ${o.idleHours ?? 0}), ${o.sessionActive ?? true})`;
  return { token, userId: user!.id };
}

export const unique = (word: string) => `${word}-${randomBytes(5).toString("hex")}`;

export function productInput(over: Record<string, unknown> = {}) {
  return {
    name: unique("Test product"),
    descriptor: "Night Rest Support",
    description: "First paragraph.",
    category: "Test category",
    ingredients: [{ name: "Magnesium glycinate", dose: "200 mg" }],
    directions: "Two capsules with water.",
    warnings: "Keep out of reach of children.",
    faqs: [{ question: "Is it vegetarian?", answer: "Yes." }],
    hsnCode: null,
    gstPercent: null,
    fssaiLicence: null,
    manufacturer: "",
    countryOfOrigin: "India",
    shelfLife: "",
    isLive: true,
    isSample: false,
    position: 0,
    variants: [{ sku: unique("SKU").toUpperCase(), name: "60 capsules", pricePaise: 99900, mrpPaise: 119900, lowStockAt: 5, weightGrams: 180 }],
    ...over,
  };
}

export function admin(token: string) {
  const auth = `Bearer ${token}`;
  return {
    get: (path: string) => request(app).get(`/api/v1/admin${path}`).set("Authorization", auth),
    post: (path: string, body: object = {}) => request(app).post(`/api/v1/admin${path}`).set("Authorization", auth).send(body),
    put: (path: string, body: object) => request(app).put(`/api/v1/admin${path}`).set("Authorization", auth).send(body),
    delete: (path: string) => request(app).delete(`/api/v1/admin${path}`).set("Authorization", auth),
  };
}

// ---- Shoppers -------------------------------------------------------------------

let visitors = 0;
/** A browser of its own: keeps its cookies, and has its own address so rate limits don't mix. */
export function shopper() {
  const agent = request.agent(app);
  visitors += 1;
  const ip = `10.${(process.pid >> 8) & 255}.${visitors >> 8}.${visitors & 255}`;
  const send = (method: "get" | "post" | "put" | "delete") => (path: string, body?: object, headers: Record<string, string> = {}) => {
    const req = agent[method](`/api/v1${path}`).set("X-Forwarded-For", ip).set(headers);
    return body ? req.send(body) : req;
  };
  return { get: send("get"), post: send("post"), put: send("put"), delete: send("delete") };
}
export type Shopper = ReturnType<typeof shopper>;

export const PASSWORD = "a good long password";
export const newEmail = () => `${unique("shopper")}@test.local`;

/** The token in the last link emailed to this address. */
export function emailedToken(email: string): string {
  const text = outbox.findLast((m) => m.to === email)?.text ?? "";
  return /#token=([A-Za-z0-9_-]{43})/.exec(text)?.[1] ?? "";
}

/** Signs up through the emailed link; the browser ends up signed in. */
export async function signUp(browser: Shopper = shopper(), email = newEmail()) {
  await browser.post("/auth/sign-up", { email }).expect(202);
  const res = await browser.post("/auth/password", { token: emailedToken(email), password: PASSWORD, name: "Asha" }).expect(200);
  return { browser, email, me: res.body };
}

/** A product on sale with one pack. */
export async function onSale({ stock = 20, pricePaise = 50_000, ...over }: { stock?: number; pricePaise?: number; isLive?: boolean; hsnCode?: string; gstPercent?: number } = {}) {
  const { token } = await adminSession();
  const input = productInput({ ...over, variants: [{ sku: unique("SKU").toUpperCase(), name: "60 capsules", pricePaise, mrpPaise: pricePaise, lowStockAt: 2, weightGrams: null }] });
  const { body } = await admin(token).post("/products", input);
  const variantId = body.product.variants[0].id as string;
  if (stock) await admin(token).post(`/variants/${variantId}/stock`, { delta: stock, reason: "received", note: "" });
  return {
    id: body.product.id as string,
    slug: body.product.slug as string,
    variantId,
    stock: async () => (await db.productVariant.findUniqueOrThrow({ where: { id: variantId } })).stock,
    setStock: (n: number) => db.productVariant.update({ where: { id: variantId }, data: { stock: n } }),
    remove: () => admin(token).delete(`/products/${body.product.id}`).expect(204),
  };
}
