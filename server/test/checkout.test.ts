import { createHmac, randomBytes } from "node:crypto";
import request from "supertest";
import { afterAll, afterEach, describe, expect, test } from "vitest";
import { expireHolds, tidy } from "../src/modules/orders/sweep.js";
import { sendConfirmations } from "../src/modules/orders/emails.js";
import { adminSession, admin, app, bank, db, KEY_SECRET, newEmail, onSale, outbox, services, shopper, signUp, unique, WEBHOOK_SECRET, type Shopper } from "./helpers.js";

afterEach(() => void (bank.down = false));
afterAll(() => db.$disconnect());

const address = { fullName: "Asha Nair", phone: "9876543210", line1: "12 Lake Road", line2: "", city: "Kochi", stateCode: "32", pincode: "682001" };
const MINUTE = 60_000;

type Over = { requestId?: string; expectedCount?: number; email?: string; address?: object; couponCode?: string; method?: string; expectedTotalPaise?: number; saveAddress?: boolean };
async function order(browser: Shopper, over: Over = {}) {
  const { method = "razorpay", couponCode = "" } = over;
  const { body } = await browser.post("/checkout/quote", { method, couponCode, pincode: "" });
  return browser.post("/checkout", { requestId: randomBytes(16).toString("hex"), email: "guest@test.local", saveAddress: false, expectedTotalPaise: body.totals.totalPaise, expectedCount: body.cart.count, ...over, method, couponCode, address: { ...address, ...over.address } });
}
/** A guest with one pack in the bag and an order waiting for payment. */
async function waiting(options: Parameters<typeof onSale>[0] & { quantity?: number; email?: string } = {}) {
  const { quantity = 1, email = newEmail(), ...sale } = options;
  const pack = await onSale(sale);
  const browser = shopper();
  await browser.post("/cart/items", { variantId: pack.variantId, quantity }).expect(200);
  const { body } = await order(browser, { email }).then((r) => (expect(r.status, JSON.stringify(r.body)).toBe(201), r));
  return { pack, browser, email, id: body.order.id as string, key: body.order.key as string, payment: body.payment as { orderId: string; amountPaise: number } };
}
type Waiting = Awaited<ReturnType<typeof waiting>>;

const sign = (orderId: string, paymentId: string) => createHmac("sha256", KEY_SECRET).update(`${orderId}|${paymentId}`).digest("hex");
const comeBack = (o: Waiting, paymentId: string, signature = sign(o.payment.orderId, paymentId)) => o.browser.post(`/orders/${o.id}/confirm`, { paymentId, signature }, { "X-Order-Key": o.key });
const webhook = (event: string, p: { id: string; orderId: string | null; amountPaise: number; currency: string; status: string; method: string }, eventId = unique("evt"), secret = WEBHOOK_SECRET) => {
  const body = JSON.stringify({ event, payload: { payment: { entity: { id: p.id, order_id: p.orderId, amount: p.amountPaise, currency: p.currency, status: p.status, method: p.method } } } });
  return request(app).post("/api/v1/webhooks/razorpay").set({ "Content-Type": "application/json", "X-Razorpay-Event-Id": eventId, "X-Razorpay-Signature": createHmac("sha256", secret).update(body).digest("hex") }).send(body);
};
const row = (id: string) => db.order.findUniqueOrThrow({ where: { id }, include: { payments: true, invoice: true, events: true } });
const timeOut = async (id: string) => {
  await db.order.update({ where: { id }, data: { holdExpiresAt: new Date(Date.now() - 5 * MINUTE) } });
  await expireHolds(services);
};
const bagCount = async (browser: Shopper) => (await browser.get("/me")).body.cart.count as number;

describe("placing an order", () => {
  test("holds the stock, copies the details and starts a payment for the full amount", async () => {
    const o = await waiting({ stock: 5, pricePaise: 40_000, quantity: 2 });
    expect(o.payment).toMatchObject({ keyId: "rzp_test_tests", amountPaise: 84_900 });
    expect(await o.pack.stock()).toBe(3);
    expect(await bagCount(o.browser)).toBe(2);
    const view = (await o.browser.get(`/orders/${o.id}`, undefined, { "X-Order-Key": o.key }).expect(200)).body.order;
    expect(view).toMatchObject({ status: "pending", paymentStatus: "unpaid", totals: { subtotalPaise: 80_000, shippingPaise: 4_900, totalPaise: 84_900 }, address: { city: "Kochi" }, invoice: null });
    expect(view.number).toMatch(/^ET\d{5,}$/);
    const moves = await db.stockMovement.findMany({ where: { variantId: o.pack.variantId, reason: "ordered" } });
    expect(moves).toMatchObject([{ delta: -2, stockAfter: 3 }]);
  });

  test("a changed total orders nothing and says the new one", async () => {
    const [pack, browser] = [await onSale({ pricePaise: 50_000 }), shopper()];
    await browser.post("/cart/items", { variantId: pack.variantId, quantity: 1 });
    const res = await order(browser, { expectedTotalPaise: 100 });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ code: "total_changed", message: "The total is now Rs. 549. Check it, then try again." });
    expect(await pack.stock()).toBe(20);
  });

  test("an empty bag, or one that ran low after the page was shown, is refused", async () => {
    expect((await shopper().post("/checkout", { requestId: "0".repeat(32), expectedCount: 1, email: "a@test.local", address, saveAddress: false, method: "razorpay", couponCode: "", expectedTotalPaise: 100 })).body.error.code).toBe("bag_empty");
    const [pack, browser] = [await onSale(), shopper()];
    await browser.post("/cart/items", { variantId: pack.variantId, quantity: 3 });
    await pack.setStock(2);
    expect((await order(browser, { expectedCount: 3 })).body.error.code).toBe("bag_changed");
  });

  test("a bag cut down to what is left can be bought as shown, and is empty once paid", async () => {
    const [low, gone, browser] = [await onSale({ pricePaise: 50_000 }), await onSale(), shopper()];
    await browser.post("/cart/items", { variantId: low.variantId, quantity: 3 });
    await browser.post("/cart/items", { variantId: gone.variantId, quantity: 1 });
    await low.setStock(2);
    await gone.setStock(0);
    const res = await order(browser);
    expect([res.status, res.body.payment?.amountPaise]).toEqual([201, 100_000]);
    expect(await low.stock()).toBe(0);
    await webhook("payment.captured", bank.pay(res.body.payment.orderId)).expect(200);
    const { items } = (await browser.get("/me")).body.cart;
    expect(items.map((i: { variantId: string; quantity: number }) => [i.variantId, i.quantity])).toEqual([[gone.variantId, 0]]);
  });

  test("details are checked", async () => {
    const [pack, browser] = [await onSale(), shopper()];
    await browser.post("/cart/items", { variantId: pack.variantId, quantity: 1 });
    const bad = async (over: Over) => (await order(browser, over).then((r) => (expect(r.status).toBe(400), r))).body.error.details[0].path;
    expect(await bad({ email: "nope" })).toBe("body.email");
    expect(await bad({ address: { pincode: "110001" } })).toBe("body.address.pincode");
    expect(await bad({ address: { fullName: "ആശ" } })).toBe("body.address.fullName");
    expect(await bad({ address: { country: "IN" } })).toBe("body.address");
    expect(await pack.stock()).toBe(20);
  });

  test("the last one goes to one of ten shoppers at once", async () => {
    const pack = await onSale({ stock: 1 });
    const browsers = Array.from({ length: 10 }, shopper);
    for (const b of browsers) await b.post("/cart/items", { variantId: pack.variantId, quantity: 1 }).expect(200);
    const results = await Promise.all(browsers.map((b) => order(b)));
    expect(results.map((r) => r.status).sort()).toEqual([201, ...Array<number>(9).fill(409)]);
    expect(await pack.stock()).toBe(0);
  });

  test("a double click makes one order", async () => {
    const [pack, browser] = [await onSale({ stock: 5 }), shopper()];
    await browser.post("/cart/items", { variantId: pack.variantId, quantity: 1 });
    const results = await Promise.all([order(browser), order(browser), order(browser)]);
    expect(new Set(results.map((r) => r.body.order.id)).size).toBe(1);
    expect(new Set(results.map((r) => r.body.payment.orderId)).size).toBe(1);
    expect(await pack.stock()).toBe(4);
  });

  test("closing the window with the last one: the bag still has it, and paying again uses the same order", async () => {
    const o = await waiting({ stock: 1 });
    expect(await o.pack.stock()).toBe(0);
    const { cart } = (await o.browser.get("/me")).body;
    expect(cart.items[0]).toMatchObject({ quantity: 1, max: 1, availability: "low" });
    const again = await order(o.browser, { email: o.email });
    expect(again.body.order.id).toBe(o.id);
    // To everyone else it is sold out.
    await shopper().post("/cart/items", { variantId: o.pack.variantId, quantity: 1 }).expect(409);
  });

  test("changing something first lets the old hold go", async () => {
    const o = await waiting({ stock: 5 });
    await o.browser.put(`/cart/items/${o.pack.variantId}`, { quantity: 5 }).expect(200);
    const next = await order(o.browser, { email: o.email });
    expect(next.status).toBe(201);
    expect(next.body.order.id).not.toBe(o.id);
    expect(await o.pack.stock()).toBe(0);
    expect((await row(o.id)).status).toBe("expired");
  });

  test("if Razorpay can't be reached the stock goes straight back", async () => {
    const [pack, browser] = [await onSale({ stock: 5 }), shopper()];
    await browser.post("/cart/items", { variantId: pack.variantId, quantity: 1 });
    bank.down = true;
    const res = await order(browser);
    expect([res.status, res.body.error.code]).toEqual([502, "payment_unreachable"]);
    expect(await pack.stock()).toBe(5);
    bank.down = false;
    expect((await order(browser)).status).toBe(201);
  });

  test("a customer's own email is used, and the address is kept once if asked", async () => {
    const [pack, { browser, email }] = [await onSale(), await signUp()];
    await browser.post("/cart/items", { variantId: pack.variantId, quantity: 1 });
    const { body } = await order(browser, { email: "other@test.local", saveAddress: true });
    expect((await row(body.order.id)).email).toBe(email);
    await order(browser, { saveAddress: true });
    expect((await browser.get("/addresses")).body.addresses).toHaveLength(1);
    // Signed in, the account opens it without the key.
    await browser.get(`/orders/${body.order.id}`).expect(200);
  });

  test("nobody else can see an order", async () => {
    const o = await waiting();
    const { browser: other } = await signUp();
    await other.get(`/orders/${o.id}`).expect(404);
    await shopper().get(`/orders/${o.id}`, undefined, { "X-Order-Key": "A".repeat(43) }).expect(404);
    await other.get(`/orders/${o.id}/invoice.pdf`).expect(404);
    await other.post(`/orders/${o.id}/check`).expect(404);
  });
});

describe("moving an order along", () => {
  const paidOrder = async (sale: Parameters<typeof waiting>[0] = {}) => {
    const o = await waiting({ stock: 5, ...sale });
    const payment = bank.pay(o.payment.orderId);
    await webhook("payment.captured", payment).expect(200);
    const staff = await adminSession();
    const step = (body: object) => admin(staff.token).post(`/orders/${o.id}/step`, body);
    const mine = async () => (await o.browser.get(`/orders/${o.id}`, undefined, { "X-Order-Key": o.key }).expect(200)).body.order;
    return { ...o, paymentId: payment.id, staff, step, mine };
  };

  test("packed, shipped with its tracking number, delivered; each says who did it", async () => {
    const o = await paidOrder();
    await o.step({ action: "pack", from: "confirmed" }).expect(200);
    expect((await o.step({ action: "ship", from: "packed", courier: "", trackingNumber: "" }).expect(400)).body.error.details[0].path).toBe("body.courier");
    await o.step({ action: "ship", from: "packed", courier: "Delhivery", trackingNumber: "AB 123" }).expect(200);
    expect(await o.mine()).toMatchObject({ status: "shipped", courier: "Delhivery", trackingNumber: "AB 123" });
    const { order } = (await o.step({ action: "deliver", from: "shipped" }).expect(200)).body;
    expect(order).toMatchObject({ status: "delivered", paymentStatus: "paid" });
    expect(order.events.map((e: { type: string }) => e.type)).toEqual(["placed", "paid", "confirmed", "packed", "shipped", "delivered"]);
    expect(order.events.at(-1).by).toMatch(/@test\.local$/);
    expect(order.events[0].by).toBeNull();
    expect(await o.pack.stock()).toBe(4);
  });

  test("steps can't be skipped, and an old page can't move it twice", async () => {
    const o = await paidOrder();
    expect((await o.step({ action: "deliver", from: "confirmed" }).expect(409)).body.error.code).toBe("wrong_step");
    const both = await Promise.all([o.step({ action: "pack", from: "confirmed" }), o.step({ action: "pack", from: "confirmed" })]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    await o.step({ action: "ship", from: "packed", courier: "Delhivery", trackingNumber: "" }).expect(200);
    const undone = await Promise.all([o.step({ action: "undo", from: "shipped" }), o.step({ action: "undo", from: "shipped" })]);
    expect(undone.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await row(o.id)).toMatchObject({ status: "packed", courier: "" });
    const unpaid = await waiting();
    await admin(o.staff.token).post(`/orders/${unpaid.id}/step`, { action: "pack", from: "pending" }).expect(409);
  });

  test("cancelling puts the stock back, frees the coupon and refunds once", async () => {
    const o = await paidOrder();
    expect((await o.step({ action: "cancel", from: "confirmed", reason: " " }).expect(400)).body.error.details[0].path).toBe("body.reason");
    const both = await Promise.all([1, 2].map(() => o.step({ action: "cancel", from: "confirmed", reason: "Customer changed their mind" })));
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await row(o.id)).toMatchObject({ status: "cancelled", paymentStatus: "refunded", holdsStock: false, payments: [{ status: "refunded", refundId: `rfnd_${o.paymentId}` }] });
    expect(bank.refunded.get(o.paymentId)).toBe(o.payment.amountPaise);
    expect(await o.pack.stock()).toBe(5);
    // The reason is for staff.
    expect(JSON.stringify(await o.mine())).not.toContain("changed their mind");
    await o.step({ action: "undo", from: "cancelled" }).expect(409);
  });

  test("not after it has shipped", async () => {
    const o = await paidOrder();
    await o.step({ action: "pack", from: "confirmed" }).expect(200);
    await o.step({ action: "ship", from: "packed", courier: "Delhivery", trackingNumber: "" }).expect(200);
    await o.step({ action: "cancel", from: "shipped", reason: "Too late" }).expect(409);
    expect(bank.refunded.has(o.paymentId)).toBe(false);
  });

  test("Razorpay down: it is cancelled, the refund stays due, and the button sends it later", async () => {
    const o = await paidOrder();
    bank.down = true;
    const { body } = await o.step({ action: "cancel", from: "confirmed", reason: "No stock" }).expect(200);
    expect([body.refundFailed, body.order.status, body.order.paymentStatus]).toEqual([true, "cancelled", "refund_due"]);
    await admin(o.staff.token).post(`/orders/${o.id}/refund`).expect(502);
    bank.down = false;
    const again = await Promise.all([1, 2].map(() => admin(o.staff.token).post(`/orders/${o.id}/refund`)));
    expect(again.every((r) => r.body.order.paymentStatus === "refunded")).toBe(true);
    expect((await row(o.id)).events.filter((e) => e.type === "refunded")).toHaveLength(1);
  });

  test("a second payment is refunded without touching the order", async () => {
    const o = await paidOrder();
    const second = bank.pay(o.payment.orderId);
    await webhook("payment.captured", second).expect(200);
    const { order } = (await admin(o.staff.token).post(`/orders/${o.id}/refund`).expect(200)).body;
    expect(order).toMatchObject({ status: "confirmed", paymentStatus: "paid" });
    expect([bank.refunded.has(second.id), bank.refunded.has(o.paymentId)]).toEqual([true, false]);
  });

  test("a late payment for an older order is refunded when its replacement is already packed", async () => {
    const [pack, { browser }] = [await onSale({ stock: 9 }), await signUp()];
    const place = async () => {
      await browser.post("/cart/items", { variantId: pack.variantId, quantity: 1 }).expect(200);
      const { body } = await order(browser);
      return { id: body.order.id as string, orderId: body.payment.orderId as string };
    };
    const old = await place();
    await timeOut(old.id);
    const kept = await place();
    await webhook("payment.captured", bank.pay(kept.orderId)).expect(200);
    await admin((await adminSession()).token).post(`/orders/${kept.id}/step`, { action: "pack", from: "confirmed" }).expect(200);
    await webhook("payment.captured", bank.pay(old.orderId)).expect(200);
    expect(await row(old.id)).toMatchObject({ status: "expired", paymentStatus: "refund_due" });
  });

  test("shoppers can't", async () => {
    const o = await paidOrder();
    await o.browser.post(`/admin/orders/${o.id}/step`, { action: "pack", from: "confirmed" }).expect(401);
    await o.browser.post(`/admin/orders/${o.id}/refund`).expect(401);
  });
});

describe("asking to cancel or return", () => {
  const DAY = 86_400_000;
  const delivered = async (sale: Parameters<typeof waiting>[0] = {}) => {
    const o = await waiting({ stock: 5, ...sale });
    const payment = bank.pay(o.payment.orderId);
    await webhook("payment.captured", payment).expect(200);
    const staff = admin((await adminSession()).token);
    const step = (body: object) => staff.post(`/orders/${o.id}/step`, body);
    const mine = async () => (await o.browser.get(`/orders/${o.id}`, undefined, { "X-Order-Key": o.key }).expect(200)).body.order;
    const ask = (kind: string, reason = "Not for me") => o.browser.post(`/orders/${o.id}/requests`, { kind, reason }, { "X-Order-Key": o.key });
    const deliver = async () => {
      await step({ action: "pack", from: "confirmed" }).expect(200);
      await step({ action: "ship", from: "packed", courier: "Delhivery" }).expect(200);
      await step({ action: "deliver", from: "shipped" }).expect(200);
    };
    return { ...o, paymentId: payment.id, staff, step, mine, ask, deliver };
  };

  test("a cancel request is asked once, seen by staff, and closed by cancelling", async () => {
    const o = await delivered();
    expect((await o.mine()).ask).toMatchObject({ cancel: true, returnUntil: null });
    await o.ask("return").expect(409);
    const both = await Promise.all([o.ask("cancel", "Ordered twice"), o.ask("cancel", "Ordered twice")]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await o.mine()).toMatchObject({ ask: { cancel: false }, requests: [{ kind: "cancel", status: "open", reason: "Ordered twice" }] });
    const { orders, requestsOpen } = (await o.staff.get("/orders?filter=request").expect(200)).body;
    expect(orders.find((x: { id: string }) => x.id === o.id)).toMatchObject({ requested: "cancel" });
    expect(requestsOpen).toBeGreaterThan(0);
    await o.step({ action: "cancel", from: "confirmed", reason: "Asked by the customer" }).expect(200);
    expect(await o.mine()).toMatchObject({ status: "cancelled", requests: [{ status: "accepted" }] });
  });

  test("shipping answers an open cancel request; staff can also say no, with a reason", async () => {
    const o = await delivered();
    await o.ask("cancel").expect(201);
    await o.staff.post(`/orders/${o.id}/request`, { accept: false, answer: " " }).expect(400);
    await o.staff.post(`/orders/${o.id}/request`, { accept: true, answer: "Yes" }).expect(409);
    await o.staff.post(`/orders/${o.id}/request`, { accept: false, answer: "Already packed for the van" }).expect(200);
    expect((await o.mine()).requests[0]).toMatchObject({ status: "declined", answer: "Already packed for the van" });
    await o.ask("cancel").expect(409);

    const late = await delivered();
    await late.ask("cancel").expect(201);
    await late.deliver();
    expect((await late.mine()).requests[0]).toMatchObject({ status: "declined" });
  });

  test("a return: asked in time, accepted, received back, refunded once", async () => {
    const o = await delivered();
    await o.deliver();
    const { ask } = await o.mine();
    expect(ask.cancel).toBe(false);
    expect(Math.round((Date.parse(ask.returnUntil) - Date.now()) / DAY)).toBe(7);
    await o.ask("return", "It didn't suit me").expect(201);
    await o.staff.post(`/orders/${o.id}/request`, { accept: true, answer: "Send it to our Kochi address." }).expect(200);
    expect(await o.mine()).toMatchObject({ status: "delivered", requests: [{ status: "accepted", answer: "Send it to our Kochi address." }] });
    await o.step({ action: "return", from: "delivered", reason: "Did not suit" }).expect(400);
    const twice = await Promise.all([1, 2].map(() => o.step({ action: "return", from: "delivered", reason: "Did not suit", restock: true })));
    expect(twice.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await row(o.id)).toMatchObject({ status: "returned", paymentStatus: "refunded" });
    expect(bank.refunded.has(o.paymentId)).toBe(true);
    expect(await o.pack.stock()).toBe(5);
    expect(await db.stockMovement.count({ where: { variantId: o.pack.variantId, reason: "returned" } })).toBe(1);
    await o.step({ action: "undo", from: "returned" }).expect(409);
  });

  test("an opened pack goes back without returning to stock", async () => {
    const o = await delivered();
    await o.deliver();
    await o.step({ action: "return", from: "delivered", reason: "Leaking lid", restock: false }).expect(200);
    expect(await o.pack.stock()).toBe(4);
    expect(await row(o.id)).toMatchObject({ status: "returned", paymentStatus: "refunded" });
  });

  test("not after the last day, and not by a stranger", async () => {
    const o = await delivered();
    await o.deliver();
    await db.order.update({ where: { id: o.id }, data: { deliveredAt: new Date(Date.now() - 7 * DAY - 1000) } });
    expect((await o.mine()).ask.returnUntil).toBeNull();
    expect((await o.ask("return").expect(409)).body.error.code).toBe("not_possible");
    await shopper().post(`/orders/${o.id}/requests`, { kind: "return", reason: "x" }).expect(404);
    await o.browser.post(`/admin/orders/${o.id}/request`, { accept: true, answer: "x" }).expect(401);
  });
});

describe("a customer's orders", () => {
  test("newest first, without ones that came to nothing, and nobody else's", async () => {
    const [pack, { browser }] = [await onSale({ stock: 9 }), await signUp()];
    const place = async () => {
      await browser.post("/cart/items", { variantId: pack.variantId, quantity: 1 }).expect(200);
      const { body } = await order(browser);
      return { id: body.order.id as string, orderId: body.payment.orderId as string };
    };
    const paid = await place();
    await webhook("payment.captured", bank.pay(paid.orderId)).expect(200);
    const abandoned = await place();
    await timeOut(abandoned.id);
    await waiting();
    const { orders, total, next } = (await browser.get("/orders").expect(200)).body;
    expect(orders.map((o: { id: string }) => o.id)).toEqual([paid.id]);
    expect([total, next]).toEqual([1, null]);
    expect(orders[0]).toMatchObject({ status: "confirmed", paymentStatus: "paid", items: [{ quantity: 1, packName: "60 capsules" }] });
    expect(orders[0]).not.toHaveProperty("accessKey");

    // Paid too late to be sent: their money is with us, so it shows.
    await pack.setStock(0);
    await webhook("payment.captured", bank.pay(abandoned.orderId)).expect(200);
    expect((await browser.get("/orders")).body.orders.map((o: { id: string }) => o.id)).toEqual([abandoned.id, paid.id]);
    expect((await browser.get(`/orders?before=${(await row(abandoned.id)).number}`)).body.orders.map((o: { id: string }) => o.id)).toEqual([paid.id]);
  });

  test("a guest has no list", async () => {
    await shopper().get("/orders").expect(401);
  });
});

describe("paying", () => {
  test("coming back signed confirms: paid, bag emptied, one invoice, one email", async () => {
    const o = await waiting({ stock: 5 });
    const payment = bank.pay(o.payment.orderId);
    const { body } = await comeBack(o, payment.id).expect(200);
    expect(body.order).toMatchObject({ status: "confirmed", paymentStatus: "paid", invoice: { isSample: true } });
    expect(await o.pack.stock()).toBe(4);
    expect(await bagCount(o.browser)).toBe(0);
    const mail = outbox.filter((m) => m.to === o.email);
    expect(mail).toHaveLength(1);
    expect(mail[0]!.text).toContain(`/order#id=${o.id}&key=${o.key}`);
  });

  test("browser, webhooks and checks together still count once", async () => {
    const o = await waiting({ stock: 5 });
    const payment = bank.pay(o.payment.orderId);
    const same = unique("evt");
    const all = await Promise.all([comeBack(o, payment.id), comeBack(o, payment.id), webhook("payment.captured", payment, same), webhook("payment.captured", payment, same), webhook("order.paid", payment), o.browser.post(`/orders/${o.id}/check`, {}, { "X-Order-Key": o.key })]);
    expect(all.map((r) => r.status)).toEqual(Array(6).fill(200));
    const after = await row(o.id);
    expect(after).toMatchObject({ status: "confirmed", paymentStatus: "paid", payments: [{ status: "captured" }] });
    expect(after.events.filter((e) => e.type === "confirmed")).toHaveLength(1);
    expect(outbox.filter((m) => m.to === o.email)).toHaveLength(1);
    expect(await o.pack.stock()).toBe(4);
  });

  test("a forged signature, or a real one for someone else's payment, is refused", async () => {
    const [o, other] = [await waiting(), await waiting()];
    const theirs = bank.pay(other.payment.orderId);
    expect((await comeBack(o, theirs.id, "0".repeat(64)).expect(400)).body.error.code).toBe("payment_not_verified");
    await comeBack(o, theirs.id, sign(other.payment.orderId, theirs.id)).expect(400);
    // Signed for this order, but Razorpay says the payment belongs to another.
    await comeBack(o, theirs.id).expect(400);
    expect((await row(o.id)).status).toBe("pending");
  });

  test("the wrong amount or currency never confirms; it is marked for refund", async () => {
    for (const over of [{ amountPaise: 100 }, { currency: "USD" }]) {
      const o = await waiting();
      const payment = bank.pay(o.payment.orderId, over);
      await comeBack(o, payment.id).expect(200);
      expect(await row(o.id)).toMatchObject({ status: "pending", paymentStatus: "refund_due" });
    }
  });

  test("a payment the bank has only agreed to is collected first; a failed one changes nothing", async () => {
    const [a, b] = [await waiting(), await waiting()];
    expect((await comeBack(a, bank.pay(a.payment.orderId, { status: "authorized" }).id)).body.order.status).toBe("confirmed");
    const failed = bank.pay(b.payment.orderId, { status: "failed" });
    await comeBack(b, failed.id).expect(200);
    await webhook("payment.failed", failed).expect(200);
    const after = await row(b.id);
    expect(after.status).toBe("pending");
    expect(after.events.map((e) => e.type)).toContain("payment_failed");
  });

  test("Razorpay down on return: still waiting, then found by asking again", async () => {
    const o = await waiting();
    const payment = bank.pay(o.payment.orderId);
    bank.down = true;
    expect((await comeBack(o, payment.id).expect(200)).body.order.status).toBe("pending");
    bank.down = false;
    expect((await o.browser.post(`/orders/${o.id}/check`, {}, { "X-Order-Key": o.key }).expect(200)).body.order.status).toBe("confirmed");
  });

  test("only webhooks signed with our secret count", async () => {
    const o = await waiting();
    const payment = bank.pay(o.payment.orderId);
    await webhook("payment.captured", payment, unique("evt"), "some-other-secret-here").expect(400);
    await request(app).post("/api/v1/webhooks/razorpay").send({ event: "payment.captured" }).expect(400);
    expect((await row(o.id)).status).toBe("pending");
    await webhook("payment.captured", payment).expect(200);
    expect((await row(o.id)).status).toBe("confirmed");
    // One about an order we don't know is accepted, so Razorpay stops sending it.
    await webhook("payment.captured", bank.pay("order_unknown")).expect(200);
  });

  test("a second payment for the same order is marked for refund", async () => {
    const o = await waiting();
    await webhook("payment.captured", bank.pay(o.payment.orderId)).expect(200);
    await webhook("payment.captured", bank.pay(o.payment.orderId)).expect(200);
    const after = await row(o.id);
    expect(after.paymentStatus).toBe("paid");
    expect(after.payments.map((p) => p.status).sort()).toEqual(["captured", "refund_due"]);
  });

  test("signing in between ordering and paying still empties the bag", async () => {
    const [{ email }, o] = [await signUp(), await waiting()];
    await o.browser.post("/auth/sign-in", { email, password: "a good long password" }).expect(200);
    expect(await bagCount(o.browser)).toBe(1);
    await comeBack(o, bank.pay(o.payment.orderId).id).expect(200);
    expect(await bagCount(o.browser)).toBe(0);
  });

  test("what was added after ordering stays in the bag", async () => {
    const [o, extra] = [await waiting({ stock: 5 }), await onSale()];
    await o.browser.post("/cart/items", { variantId: extra.variantId, quantity: 1 }).expect(200);
    await o.browser.put(`/cart/items/${o.pack.variantId}`, { quantity: 3 }).expect(200);
    await comeBack(o, bank.pay(o.payment.orderId).id).expect(200);
    const { items } = (await o.browser.get("/me")).body.cart;
    expect(items.map((i: { variantId: string; quantity: number }) => [i.variantId, i.quantity]).sort()).toEqual([[extra.variantId, 1], [o.pack.variantId, 2]].sort());
  });
});

describe("when the time runs out", () => {
  test("the stock goes back and the bag stays", async () => {
    const o = await waiting({ stock: 3, quantity: 2 });
    await expireHolds(services);
    expect((await row(o.id)).status).toBe("pending");
    await timeOut(o.id);
    expect((await row(o.id)).status).toBe("expired");
    expect(await o.pack.stock()).toBe(3);
    expect(await bagCount(o.browser)).toBe(2);
  });

  test("an order that was paid, unnoticed, is confirmed instead", async () => {
    const o = await waiting();
    bank.pay(o.payment.orderId);
    await timeOut(o.id);
    expect(await row(o.id)).toMatchObject({ status: "confirmed", paymentStatus: "paid" });
  });

  test("while Razorpay can't say, it waits; after an hour it lets go", async () => {
    const o = await waiting({ stock: 1 });
    bank.down = true;
    await timeOut(o.id);
    expect((await row(o.id)).status).toBe("pending");
    await db.order.update({ where: { id: o.id }, data: { holdExpiresAt: new Date(Date.now() - 61 * MINUTE) } });
    await expireHolds(services);
    expect((await row(o.id)).status).toBe("expired");
    expect(await o.pack.stock()).toBe(1);
  });

  test("paying late: confirmed if it is still in stock, marked for refund if not", async () => {
    const [there, gone] = [await waiting({ stock: 1 }), await waiting({ stock: 1 })];
    for (const o of [there, gone]) await timeOut(o.id);
    await gone.pack.setStock(0);
    for (const o of [there, gone]) await webhook("payment.captured", bank.pay(o.payment.orderId)).expect(200);
    expect(await row(there.id)).toMatchObject({ status: "confirmed", paymentStatus: "paid" });
    expect(await there.pack.stock()).toBe(0);
    expect(await row(gone.id)).toMatchObject({ status: "expired", paymentStatus: "refund_due", invoice: null });
    const { token } = await adminSession();
    const { body } = await admin(token).get("/orders?filter=refund").expect(200);
    expect(body.orders.map((x: { id: string }) => x.id)).toContain(gone.id);
    expect(body.refundsDue).toBeGreaterThan(0);
  });

  test("paying an order that a newer one replaced doesn't buy the goods twice", async () => {
    for (const paidToo of [false, true]) {
      const old = await waiting({ stock: 9 });
      const newer = await order(old.browser, { email: old.email, address: { city: "Aluva" } });
      expect(newer.status).toBe(201);
      if (paidToo) await webhook("payment.captured", bank.pay(newer.body.payment.orderId)).expect(200);
      await webhook("payment.captured", bank.pay(old.payment.orderId)).expect(200);
      expect(await row(old.id)).toMatchObject({ status: "expired", paymentStatus: "refund_due", invoice: null });
      expect((await row(newer.body.order.id)).status).toBe(paidToo ? "confirmed" : "pending");
      expect(await old.pack.stock()).toBe(8);
    }
  });

  test("a stranger's order with the same email address doesn't stop a late payment", async () => {
    const o = await waiting();
    await timeOut(o.id);
    await waiting({ email: o.email });
    await webhook("payment.captured", bank.pay(o.payment.orderId)).expect(200);
    expect(await row(o.id)).toMatchObject({ status: "confirmed", paymentStatus: "paid" });
  });

  test("signing in and ordering again still counts as replacing the guest's order", async () => {
    const [{ email }, o] = [await signUp(), await waiting({ stock: 5 })];
    await timeOut(o.id);
    await o.browser.post("/auth/sign-in", { email, password: "a good long password" }).expect(200);
    expect((await order(o.browser)).status).toBe(201);
    await webhook("payment.captured", bank.pay(o.payment.orderId)).expect(200);
    expect(await row(o.id)).toMatchObject({ status: "expired", paymentStatus: "refund_due" });
  });

  test("a confirmation cut off by a restart is sent again, but not while it is still going out", async () => {
    const o = await waiting();
    const began = (minutesAgo: number) => db.order.update({ where: { id: o.id }, data: { status: "confirmed", confirmedAt: new Date(), emailingAt: new Date(Date.now() - minutesAgo * MINUTE) } });
    const sent = () => outbox.filter((m) => m.to === o.email).length;
    await began(1);
    await sendConfirmations(db, services, o.id);
    expect(sent()).toBe(0);
    await began(11);
    await sendConfirmations(db, services, o.id);
    await sendConfirmations(db, services, o.id);
    expect(sent()).toBe(1);
  });

  test("a confirmation that could not be sent is sent later", async () => {
    const o = await waiting();
    const broken = { ...services, send: () => Promise.reject(new Error("no")) };
    await db.order.update({ where: { id: o.id }, data: { status: "confirmed", confirmedAt: new Date() } });
    await sendConfirmations(db, broken, o.id);
    expect((await row(o.id)).emailedAt).toBeNull();
    await sendConfirmations(db, services, o.id);
    expect(outbox.filter((m) => m.to === o.email)).toHaveLength(1);
  });

  test("old guest bags and links are closed; bags in use are not", async () => {
    const [old, fresh, pack] = [shopper(), shopper(), await onSale()];
    for (const b of [old, fresh]) await b.post("/cart/items", { variantId: pack.variantId, quantity: 1 });
    const [a, b] = await db.cartItem.findMany({ where: { variantId: pack.variantId }, orderBy: { createdAt: "asc" } });
    const past = new Date(Date.now() - 91 * 24 * 60 * MINUTE);
    await db.$executeRaw`update shop.cart set updated_at = ${past} where id in (${a!.cartId}::uuid, ${b!.cartId}::uuid)`;
    await db.$executeRaw`update shop.cart_item set updated_at = ${past} where cart_id = ${a!.cartId}::uuid`;
    await tidy(db);
    expect([await bagCount(old), await bagCount(fresh)]).toEqual([0, 1]);
  });
});

describe("coupons", () => {
  const coupon = (data: object = {}) => db.coupon.create({ data: { code: unique("C").replace("-", "").toUpperCase(), kind: "percent", value: 10, ...data } });

  test("typed loosely, it comes off the total, and its use is given back if unpaid", async () => {
    const c = await coupon({ maxUses: 1 });
    const [pack, browser] = [await onSale({ pricePaise: 50_000 }), shopper()];
    await browser.post("/cart/items", { variantId: pack.variantId, quantity: 1 });
    const placed = await order(browser, { couponCode: ` ${c.code.toLowerCase().slice(0, 3)}-${c.code.toLowerCase().slice(3)} ` });
    expect(placed.body.payment.amountPaise).toBe(49_900);

    const second = shopper();
    await second.post("/cart/items", { variantId: pack.variantId, quantity: 1 });
    const q = async () => (await second.post("/checkout/quote", { method: "razorpay", couponCode: c.code, pincode: "" })).body.coupon.problem;
    expect(await q()).toBe("That code has been used up.");
    await timeOut(placed.body.order.id);
    expect(await q()).toBeNull();
  });

  test("the last use goes to one of five orders at once", async () => {
    const [c, pack] = [await coupon({ maxUses: 1 }), await onSale({ pricePaise: 50_000 })];
    const browsers = Array.from({ length: 5 }, shopper);
    for (const b of browsers) await b.post("/cart/items", { variantId: pack.variantId, quantity: 1 });
    const results = await Promise.all(browsers.map((b) => order(b, { couponCode: c.code, expectedTotalPaise: 49_900 })));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(await pack.stock()).toBe(19);
  });

  test("an old order can't be paid late to use a coupon past its limit, or after a day", async () => {
    const c = await coupon({ maxUsesPerEmail: 1 });
    const email = newEmail();
    const place = async () => {
      const [pack, browser] = [await onSale({ stock: 5, pricePaise: 50_000 }), shopper()];
      await browser.post("/cart/items", { variantId: pack.variantId, quantity: 1 });
      const { body } = await order(browser, { email, couponCode: c.code });
      return { pack, id: body.order.id as string, orderId: body.payment.orderId as string };
    };
    const first = await place();
    await timeOut(first.id);
    const second = await place();
    await webhook("payment.captured", bank.pay(second.orderId)).expect(200);
    await webhook("payment.captured", bank.pay(first.orderId)).expect(200);
    expect(await row(second.id)).toMatchObject({ status: "confirmed" });
    expect(await row(first.id)).toMatchObject({ status: "expired", paymentStatus: "refund_due" });
    expect(await first.pack.stock()).toBe(5);

    // Yesterday's price is not kept open for ever.
    const old = await waiting({ stock: 5 });
    await timeOut(old.id);
    await db.order.update({ where: { id: old.id }, data: { createdAt: new Date(Date.now() - 25 * 60 * MINUTE) } });
    await webhook("payment.captured", bank.pay(old.payment.orderId)).expect(200);
    expect(await row(old.id)).toMatchObject({ status: "expired", paymentStatus: "refund_due" });
  });

  test("guessing codes is stopped; a right code and no code are not", async () => {
    const [c, pack, browser] = [await coupon(), await onSale(), shopper()];
    await browser.post("/cart/items", { variantId: pack.variantId, quantity: 1 });
    const ask = (couponCode: string) => browser.post("/checkout/quote", { method: "razorpay", couponCode, pincode: "" });
    for (let i = 0; i < 40; i += 1) expect((await ask(c.code)).status).toBe(200);
    const min = await coupon({ minSubtotalPaise: 9_000_000 });
    for (let i = 0; i < 31; i += 1) expect((await ask(min.code)).body.coupon.problem).toMatch(/^Add Rs/);
    await Promise.all(Array.from({ length: 30 }, (_, i) => ask(`GUESS${i}`)));
    // The total still comes, only without the coupon.
    const { status, body } = await ask(c.code);
    expect([status, body.coupon.problem, body.totals.discountPaise]).toEqual([200, "Too many wrong codes. Wait 15 minutes, then try again.", 0]);
    expect((await ask("")).body.coupon).toBeNull();
  });

  test("closing the payment window doesn't use up a one-use code", async () => {
    const [c, pack, { browser }] = [await coupon({ maxUses: 1, maxUsesPerEmail: 1 }), await onSale({ pricePaise: 50_000 }), await signUp()];
    await browser.post("/cart/items", { variantId: pack.variantId, quantity: 1 });
    expect((await order(browser, { couponCode: c.code })).body.payment.amountPaise).toBe(49_900);
    const again = await browser.post("/checkout/quote", { method: "razorpay", couponCode: c.code, pincode: "" });
    expect(again.body.coupon.problem).toBeNull();
    expect((await order(browser, { couponCode: c.code, address: { city: "Aluva" } })).body.payment.amountPaise).toBe(49_900);
  });

  test("once per email address, a minimum, and dates", async () => {
    const [once, min, past] = [await coupon({ maxUsesPerEmail: 1 }), await coupon({ minSubtotalPaise: 60_000 }), await coupon({ endsAt: new Date(Date.now() - 1000) })];
    const email = newEmail();
    const buy = async (couponCode: string) => {
      const [pack, browser] = [await onSale({ pricePaise: 50_000 }), shopper()];
      await browser.post("/cart/items", { variantId: pack.variantId, quantity: 1 });
      const res = await order(browser, { email, couponCode, expectedTotalPaise: 49_900 });
      return res.body.error?.message ?? res.status;
    };
    expect(await buy(once.code)).toBe(201);
    expect(await buy(once.code)).toBe("You have already used that code.");
    expect(await buy(min.code)).toBe("Add Rs. 100 more to use that code.");
    expect(await buy(past.code)).toBe("That code isn’t valid.");
  });
});
