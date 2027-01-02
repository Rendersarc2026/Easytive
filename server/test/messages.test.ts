import { createHmac, randomBytes } from "node:crypto";
import request from "supertest";
import { afterAll, describe, expect, test } from "vitest";
import { sendMessages } from "../src/modules/orders/messages.js";
import { settle } from "../src/modules/orders/settle.js";
import { admin, adminSession, app, bank, db, newEmail, onSale, outbox, services, shopper, unique, WEBHOOK_SECRET } from "./helpers.js";

afterAll(() => db.$disconnect());

const MINUTE = 60_000;
const address = { fullName: "Asha Nair", phone: "9876543210", line1: "12 Lake Road", line2: "", city: "Kochi", stateCode: "32", pincode: "682001" };

/** A paid order, whose confirmation has gone out. */
async function bought() {
  const [pack, browser, email] = [await onSale({ stock: 5 }), shopper(), newEmail()];
  await browser.post("/cart/items", { variantId: pack.variantId, quantity: 1 }).expect(200);
  const { totals, cart } = (await browser.post("/checkout/quote", { method: "razorpay", couponCode: "", pincode: "" })).body;
  const { body } = await browser.post("/checkout", { requestId: randomBytes(16).toString("hex"), expectedCount: cart.count, expectedTotalPaise: totals.totalPaise, email, address, saveAddress: false, method: "razorpay", couponCode: "" }).expect(201);
  const { id, key, number } = body.order as { id: string; key: string; number: string };
  const payment = bank.pay(body.payment.orderId);
  await settle(db, payment);
  await sendMessages(db, services, id);
  const api = admin((await adminSession()).token);
  const step = (action: string, from: string, more: object = {}) => api.post(`/orders/${id}/step`, { action, from, ...more }).expect(200);
  return {
    id, key, number, email, browser, payment, api, step,
    pack: () => step("pack", "confirmed"),
    ship: () => step("ship", "packed", { courier: "Delhivery", trackingNumber: "AB 123" }),
    deliver: () => step("deliver", "shipped"),
    ask: (kind: string) => browser.post(`/orders/${id}/requests`, { kind, reason: "Not for me" }, { "X-Order-Key": key }).expect(201),
    mail: () => outbox.filter((m) => m.to === email),
    last: () => outbox.findLast((m) => m.to === email)!,
    /** The five minutes pass, and the timer comes round. */
    later: async () => {
      await db.message.updateMany({ where: { orderId: id, status: "waiting" }, data: { dueAt: new Date() } });
      await sendMessages(db, services, id);
    },
    log: async () => (await db.message.findMany({ where: { orderId: id }, orderBy: { id: "asc" } })).map((m) => `${m.kind} ${m.status}`),
  };
}
const refundFailed = (paymentId: string, refundId: string, amount: number, eventId = unique("evt")) => {
  const body = JSON.stringify({ event: "refund.failed", payload: { refund: { entity: { id: refundId, payment_id: paymentId, amount, status: "failed" } }, payment: { entity: { id: paymentId, order_id: null, amount, currency: "INR", status: "captured", method: "upi" } } } });
  return request(app).post("/api/v1/webhooks/razorpay").set({ "Content-Type": "application/json", "X-Razorpay-Event-Id": eventId, "X-Razorpay-Signature": createHmac("sha256", WEBHOOK_SECRET).update(body).digest("hex") }).send(body).expect(200);
};

describe("sending", () => {
  test("two senders at once send one email", async () => {
    const o = await bought();
    await o.pack();
    await o.ship();
    await db.message.updateMany({ where: { orderId: o.id, status: "waiting" }, data: { dueAt: new Date() } });
    await Promise.all([1, 2, 3].map(() => sendMessages(db, services, o.id)));
    expect(o.mail()).toHaveLength(2);
  });

  test("one cut off by a restart is sent again, but not while it is still going out", async () => {
    const o = await bought();
    const began = (minutesAgo: number) => db.message.updateMany({ where: { orderId: o.id }, data: { status: "sending", claimedAt: new Date(Date.now() - minutesAgo * MINUTE) } });
    await began(1);
    await sendMessages(db, services, o.id);
    expect(o.mail()).toHaveLength(1);
    await began(11);
    await sendMessages(db, services, o.id);
    await sendMessages(db, services, o.id);
    expect(o.mail()).toHaveLength(2);
  });

  test("a failure waits and is tried again; the sixth is the last, and an owner can send it again", async () => {
    const o = await bought();
    const broken = { ...services, send: () => Promise.reject(new Error("no")) };
    await db.message.updateMany({ where: { orderId: o.id }, data: { status: "waiting", tries: 0 } });
    for (const minutes of [1, 5, 30, 120, 720]) {
      await sendMessages(db, broken, o.id);
      const m = await db.message.findFirstOrThrow({ where: { orderId: o.id } });
      expect([m.status, Math.round((m.dueAt.getTime() - Date.now()) / MINUTE)]).toEqual(["waiting", minutes]);
      await db.message.update({ where: { id: m.id }, data: { dueAt: new Date() } });
    }
    await sendMessages(db, broken, o.id);
    expect(await o.log()).toEqual(["confirmed failed"]);

    const { order } = (await o.api.get(`/orders/${o.id}`).expect(200)).body;
    expect(order.messages).toMatchObject([{ kind: "confirmed", status: "failed", canResend: true }]);
    const path = `/orders/${o.id}/messages/${order.messages[0].id}/send`;
    const staff = admin((await adminSession({ access: "staff" })).token);
    await staff.post(path).expect(403);
    await shopper().post(`/admin${path}`).expect(401);
    await o.api.post(`/orders/${(await bought()).id}/messages/${order.messages[0].id}/send`).expect(404);
    expect((await o.api.post(path).expect(200)).body.order.messages).toMatchObject([{ status: "sent" }]);
    expect(o.mail()).toHaveLength(2);
  });
});

describe("each step", () => {
  test("nothing for packed; shipped and delivered go after five minutes, with the order's link", async () => {
    const o = await bought();
    await o.pack();
    await o.later();
    expect(o.mail()).toHaveLength(1);
    await o.ship();
    const { dueAt } = await db.message.findFirstOrThrow({ where: { orderId: o.id, kind: "shipped" } });
    expect(Math.round((dueAt.getTime() - Date.now()) / MINUTE)).toBe(5);
    await sendMessages(db, services, o.id);
    expect(o.mail()).toHaveLength(1);
    await o.later();
    expect(o.last().subject).toBe(`Your order ${o.number} is on its way`);
    expect(o.last().text).toContain("Delivered by: Delhivery\nTracking number: AB 123\n");
    expect(o.last().text).toContain(`/order#id=${o.id}&key=${o.key}`);
    await o.deliver();
    await o.later();
    expect(o.last().text).toMatch(/was delivered\..*\n\nYou can ask to return it until \d+ \w+, on your order page\. Packs must be unopened\./);
  });

  test("a step undone in time sends nothing; done again, it sends once with the new details", async () => {
    const o = await bought();
    await o.pack();
    await o.ship();
    await o.step("undo", "shipped");
    await o.step("ship", "packed", { courier: "Blue Dart" });
    await o.later();
    expect(await o.log()).toEqual(["confirmed sent", "shipped dropped", "shipped sent"]);
    expect(o.last().text).toContain("Blue Dart");
    await o.deliver();
    await o.step("undo", "delivered");
    await o.later();
    expect((await o.log()).at(-1)).toBe("delivered dropped");
    expect(o.mail()).toHaveLength(2);
  });

  test("cancelled and refunded together is one email, and staff's reason isn't in it", async () => {
    const o = await bought();
    await o.step("cancel", "confirmed", { reason: "Suspicious buyer" });
    await o.later();
    expect(o.mail()).toHaveLength(2);
    expect(o.last().text).toMatch(/was cancelled\. We’ve sent your money back to the way you paid\./);
    expect(o.last().text).not.toContain("Suspicious");
  });

  test("a refund that goes later has an email of its own", async () => {
    const o = await bought();
    bank.down = true;
    await o.step("cancel", "confirmed", { reason: "No stock" });
    bank.down = false;
    await o.later();
    expect(o.last().text).toContain("We’re sending your money back, and will email you when it has gone.");
    await o.api.post(`/orders/${o.id}/refund`).expect(200);
    await o.later();
    expect(o.last().text).toContain("We’ve sent Rs. 549 back to the way you paid");
    expect(o.mail()).toHaveLength(3);
  });

  test("answers to requests carry staff's words; one overtaken by the courier is told in the shipping email", async () => {
    const o = await bought();
    await o.ask("cancel");
    await o.api.post(`/orders/${o.id}/request`, { accept: false, answer: "It is on the van" }).expect(200);
    await o.later();
    expect(o.last().text).toContain("we can’t cancel your order " + o.number + ". Our answer:\n\nIt is on the van\n");
    await o.pack();
    await o.ship();
    await o.later();
    expect(o.last().text).not.toContain("You asked to cancel");
    await o.deliver();
    await o.ask("return");
    await o.api.post(`/orders/${o.id}/request`, { accept: true, answer: "Send it to Kochi" }).expect(200);
    await o.later();
    expect(o.last().text).toContain("Send it to Kochi\n\nWe’ll send your money back once it has arrived.");
    await o.step("return", "delivered", { reason: "Secret note", restock: true });
    await o.later();
    expect(o.last()).toMatchObject({ subject: `We have your return for order ${o.number}`, text: expect.not.stringContaining("Secret note") });

    const late = await bought();
    await late.ask("cancel");
    await late.pack();
    await late.ship();
    await late.later();
    expect(late.last().text).toContain("You asked to cancel this order, but it had already been handed to the courier.");
  });
});

describe("track my order", () => {
  const find = (number: string, email: string, browser = shopper()) => browser.post("/orders/find", { number, email });

  test("the link is emailed for the right pair only, and the answer never tells", async () => {
    const [o, other] = [await bought(), await bought()];
    const digits = o.number.slice(2);
    for (const [number, email] of [[o.number, other.email], [other.number, o.email], ["ET999999999", o.email]] as const) {
      expect((await find(number, email).expect(202)).body).toEqual({ sent: true });
    }
    await Promise.all([o.later(), other.later()]);
    expect([o.mail().length, other.mail().length]).toEqual([1, 1]);

    expect((await find(` et ${digits}`, ` ${o.email.toUpperCase()} `).expect(202)).body).toEqual({ sent: true });
    expect(o.mail()).toHaveLength(1);
    await o.later();
    expect(o.last().text).toContain(`/order#id=${o.id}&key=${o.key}`);
    expect((await find("my order", o.email).expect(400)).body.error.details[0]).toEqual({ path: "body.number", message: "Enter the number from your order email." });
  });

  test("one inbox can't be flooded", async () => {
    const o = await bought();
    for (let i = 0; i < 5; i += 1) await find(o.number, o.email).expect(202);
    await find(o.number, o.email).expect(429);
    await o.later();
    expect(o.mail()).toHaveLength(2);
  });
});

describe("a refund the bank sent back", () => {
  test("shows as owed again, is not refunded twice, and is closed by an owner", async () => {
    const o = await bought();
    await o.step("cancel", "confirmed", { reason: "No stock" });
    await o.later();
    const refundId = `rfnd_${o.payment.id}`;
    await refundFailed(o.payment.id, refundId, o.payment.amountPaise);
    await refundFailed(o.payment.id, refundId, o.payment.amountPaise);
    const see = async () => (await o.api.get(`/orders/${o.id}`).expect(200)).body.order;
    expect(await see()).toMatchObject({ status: "cancelled", paymentStatus: "refund_due", payments: [{ status: "refund_failed", refundId }] });
    expect((await see()).events.filter((e: { type: string }) => e.type === "refund_failed")).toHaveLength(1);
    const owed = (await o.api.get(`/orders?filter=refund&q=${o.number}`).expect(200)).body.orders;
    expect(owed).toMatchObject([{ id: o.id, refundDue: true }]);

    bank.refunded.delete(o.payment.id);
    await o.api.post(`/orders/${o.id}/refund`).expect(200);
    expect(bank.refunded.has(o.payment.id)).toBe(false);

    await o.step("paid_back", "cancelled");
    expect(await see()).toMatchObject({ paymentStatus: "refunded", payments: [{ status: "paid_back" }] });
    await o.later();
    expect(o.last().text).toContain("We’ve sent you Rs. 549 back");
    // Razorpay says it once more, as a new event: it stays closed.
    await refundFailed(o.payment.id, refundId, o.payment.amountPaise);
    expect(await see()).toMatchObject({ paymentStatus: "refunded" });
    await o.api.post(`/orders/${o.id}/step`, { action: "paid_back", from: "cancelled" }).expect(409);
  });

  test("one we know nothing of, or a part refund made in the dashboard, changes nothing", async () => {
    const o = await bought();
    await refundFailed("pay_unknown", "rfnd_x", 100);
    await refundFailed(o.payment.id, "rfnd_part", 100);
    expect((await o.api.get(`/orders/${o.id}`)).body.order).toMatchObject({ paymentStatus: "paid", payments: [{ status: "captured" }] });
  });
});
