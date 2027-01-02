import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { invoiceLines, printableLines } from "../src/modules/invoices/pdf.js";
import { DEFAULTS } from "../src/modules/settings/settings.service.js";
import { sendMessages } from "../src/modules/orders/messages.js";
import { admin, adminSession, db, newEmail, onSale, outbox, services, shopper } from "./helpers.js";

// Changes the shared settings, so everything that depends on them is in this one file.

const address = { fullName: "Asha Nair", phone: "9876543210", line1: "12 Lake Road", line2: "", city: "Kochi", stateCode: "32", pincode: "682001" };
const seller = { ...DEFAULTS.seller, legalName: "Easytive Test Pvt Ltd", address: "1 Test Street, Kochi", gstin: "32ABCDE1234F1Z5" };
let api: ReturnType<typeof admin>;

beforeAll(async () => void (api = admin((await adminSession()).token)));
afterAll(async () => {
  await db.storeSetting.updateMany({ where: { key: { in: Object.keys(DEFAULTS) } }, data: { isActive: false } });
  await db.$disconnect();
});

async function buyWithCash(sale: Parameters<typeof onSale>[0] = {}, to: object = {}) {
  const [pack, browser] = [await onSale(sale), shopper()];
  await browser.post("/cart/items", { variantId: pack.variantId, quantity: 1 }).expect(200);
  const { totals, methods, cart } = (await browser.post("/checkout/quote", { method: "cod", couponCode: "", pincode: "" })).body;
  const body = { requestId: randomBytes(16).toString("hex"), expectedCount: cart.count, email: newEmail(), address: { ...address, ...to }, saveAddress: false, method: "cod", couponCode: "", expectedTotalPaise: totals.totalPaise };
  const res = await browser.post("/checkout", body);
  return { pack, browser, methods, body, res };
}

describe("settings", () => {
  test("only an admin can read or change them", async () => {
    await shopper().get("/admin/settings").expect(401);
    await shopper().put("/admin/settings", DEFAULTS).expect(401);
  });

  test("bad values are refused, by field", async () => {
    const bad = async (over: object) => (await api.put("/settings", { ...DEFAULTS, ...over }).expect(400)).body.error.details[0].path;
    expect(await bad({ delivery: { ...DEFAULTS.delivery, chargePaise: -1 } })).toBe("body.delivery.chargePaise");
    expect(await bad({ delivery: { ...DEFAULTS.delivery, blockedPincodes: ["12"] } })).toBe("body.delivery.blockedPincodes.0");
    expect(await bad({ seller: { ...seller, gstin: "nonsense" } })).toBe("body.seller.gstin");
    expect(await bad({ seller: { ...seller, stateCode: "33" } })).toBe("body.seller.gstin");
    expect(await bad({ seller: { ...seller, invoicePrefix: "TEST" } })).toBe("body.seller.invoicePrefix");
  });

  test("the free-delivery amount shows in the bag; an older saved row still works", async () => {
    await db.storeSetting.upsert({ where: { key: "delivery" }, create: { key: "delivery", value: { freeFromPaise: 150_000 } }, update: { value: { freeFromPaise: 150_000 }, isActive: true } });
    expect((await shopper().get("/me")).body.cart.freeDelivery.fromPaise).toBe(150_000);
    expect((await api.get("/settings")).body.settings.delivery).toEqual({ freeFromPaise: 150_000, chargePaise: 4_900, blockedPincodes: [] });
  });

  test("cash on delivery is off until switched on, then follows its fee and limit", async () => {
    expect((await buyWithCash()).res.body.error.code).toBe("method_unavailable");
    await api.put("/settings", { ...DEFAULTS, cod: { enabled: true, feePaise: 2_500, maxOrderPaise: 100_000 } }).expect(200);
    const { pack, browser, body, res } = await buyWithCash();
    // The answer got lost and the page asks again: the same order, not a second one or an empty bag.
    const again = await browser.post("/checkout", body);
    expect([again.status, again.body.order.id]).toEqual([201, res.body.order.id]);
    expect([res.status, res.body.payment, res.body.order.status]).toEqual([201, null, "confirmed"]);
    expect(await pack.stock()).toBe(19);
    expect((await browser.get("/me")).body.cart.count).toBe(0);
    const { order } = (await api.get(`/orders/${res.body.order.id}`).expect(200)).body;
    expect(order).toMatchObject({ method: "cod", paymentStatus: "unpaid", totals: { codFeePaise: 2_500, totalPaise: 57_400 }, payments: [] });
    expect((await buyWithCash({ pricePaise: 150_000 })).res.body.error.message).toBe("Cash on delivery is for orders up to Rs. 1,000.");
  });

  test("cash is marked received on delivery, or later, and undone with it; cancelling refunds nothing", async () => {
    const step = async (id: string, body: object) => (await api.post(`/orders/${id}/step`, body).expect(200)).body.order;
    const { id } = (await buyWithCash()).res.body.order;
    await step(id, { action: "pack", from: "confirmed" });
    await step(id, { action: "ship", from: "packed", courier: "Own delivery", trackingNumber: "" });
    await api.post(`/orders/${id}/step`, { action: "deliver", from: "shipped" }).expect(400);
    expect(await step(id, { action: "deliver", from: "shipped", cashReceived: false })).toMatchObject({ status: "delivered", paymentStatus: "unpaid" });
    expect(await step(id, { action: "cash", from: "delivered" })).toMatchObject({ paymentStatus: "paid" });
    await api.post(`/orders/${id}/step`, { action: "cash", from: "delivered" }).expect(409);
    expect(await step(id, { action: "undo", from: "delivered" })).toMatchObject({ status: "shipped", paymentStatus: "unpaid" });

    const { pack, res } = await buyWithCash();
    expect(await step(res.body.order.id, { action: "cancel", from: "confirmed", reason: "Wrong address" })).toMatchObject({ status: "cancelled", paymentStatus: "unpaid" });
    expect(await pack.stock()).toBe(20);
  });

  test("cash paid on delivery is due back after a return, until marked as paid back", async () => {
    const step = async (id: string, body: object) => (await api.post(`/orders/${id}/step`, body).expect(200)).body.order;
    const { id } = (await buyWithCash()).res.body.order;
    await step(id, { action: "pack", from: "confirmed" });
    await step(id, { action: "ship", from: "packed", courier: "Own delivery" });
    await step(id, { action: "deliver", from: "shipped", cashReceived: true });
    expect(await step(id, { action: "return", from: "delivered", reason: "Damaged", restock: false })).toMatchObject({ status: "returned", paymentStatus: "refund_due" });
    const due = async () => (await api.get("/orders?filter=refund")).body.orders.some((o: { id: string; refundDue: boolean }) => o.id === id && o.refundDue);
    expect(await due()).toBe(true);
    expect(await step(id, { action: "paid_back", from: "returned" })).toMatchObject({ paymentStatus: "refunded" });
    expect(await due()).toBe(false);
    await api.post(`/orders/${id}/step`, { action: "paid_back", from: "returned" }).expect(409);
  });

  test("emails about a cash order say what to have ready, and never talk of a card refund", async () => {
    const { body, res } = await buyWithCash();
    const { id } = res.body.order;
    const step = (action: string, from: string, more: object = {}) => api.post(`/orders/${id}/step`, { action, from, ...more }).expect(200);
    const next = async () => {
      await db.message.updateMany({ where: { orderId: id, status: "waiting" }, data: { dueAt: new Date() } });
      await sendMessages(db, services, id);
      return outbox.findLast((m) => m.to === body.email)!.text;
    };
    expect(await next()).toContain("to pay when it arrives");
    await step("pack", "confirmed");
    await step("ship", "packed", { courier: "Own delivery" });
    const shipped = await next();
    expect(shipped).toMatch(/Please keep Rs\. \d+ ready for the courier\./);
    expect(shipped).not.toContain("Tracking number");
    await step("deliver", "shipped", { cashReceived: true });
    await next();
    await step("return", "delivered", { reason: "Damaged", restock: false });
    expect(await next()).toContain("As you paid in cash, we’ll contact you about how to send it.");
    await step("paid_back", "returned");
    expect(await next()).toMatch(/We’ve sent you Rs\. \d+ back, for order ET\d+\.\n/);

    const unpaid = await buyWithCash();
    await api.post(`/orders/${unpaid.res.body.order.id}/step`, { action: "cancel", from: "confirmed", reason: "x" }).expect(200);
    await db.message.updateMany({ where: { orderId: unpaid.res.body.order.id }, data: { dueAt: new Date() } });
    await sendMessages(db, services, unpaid.res.body.order.id);
    expect(outbox.findLast((m) => m.to === unpaid.body.email)!.text).toContain("was cancelled. There is nothing to pay.");
  });

  test("a PIN code on the list is not served", async () => {
    await api.put("/settings", { ...DEFAULTS, delivery: { ...DEFAULTS.delivery, blockedPincodes: ["695001"] }, cod: { enabled: true, feePaise: 0, maxOrderPaise: 100_000 } }).expect(200);
    const { browser, pack, res } = await buyWithCash({}, { pincode: "695001" });
    expect(res.body.error.code).toBe("not_served");
    expect(await pack.stock()).toBe(20);
    expect((await browser.post("/checkout/quote", { method: "razorpay", couponCode: "", pincode: "695001" })).body.pinProblem).toMatch(/don’t deliver/);
  });
});

describe("staff access", () => {
  test("staff move orders along and nothing else", async () => {
    await api.put("/settings", { ...DEFAULTS, cod: { enabled: true, feePaise: 0, maxOrderPaise: 500_000 } }).expect(200);
    const staff = admin((await adminSession({ access: "staff" })).token);
    const { pack, res } = await buyWithCash();
    const { id } = res.body.order;
    const refused = async (sent: Promise<{ status: number; body: { error?: { code: string } } }>) => {
      const answer = await sent;
      expect([answer.status, answer.body.error?.code]).toEqual([403, "owner_only"]);
    };
    await staff.get("/orders").expect(200);
    await staff.get(`/orders/${id}`).expect(200);
    await staff.get(`/orders/${id}/invoice.pdf`).expect(200);
    const step = (body: object) => staff.post(`/orders/${id}/step`, body);
    await step({ action: "pack", from: "confirmed" }).expect(200);
    await refused(step({ action: "cancel", from: "packed", reason: "x" }));
    await step({ action: "undo", from: "packed" }).expect(200);
    await step({ action: "pack", from: "confirmed" }).expect(200);
    await step({ action: "ship", from: "packed", courier: "Van" }).expect(200);
    await step({ action: "deliver", from: "shipped", cashReceived: false }).expect(200);
    await step({ action: "cash", from: "delivered" }).expect(200);
    await refused(step({ action: "return", from: "delivered", reason: "x", restock: true }));
    await refused(step({ action: "paid_back", from: "returned" }));

    await refused(staff.post(`/orders/${id}/refund`));
    await refused(staff.post(`/orders/${id}/request`, { accept: false, answer: "x" }));
    for (const path of ["/products", "/coupons", "/customers", "/settings", "/sales?from=2027-01-01&to=2027-01-02", "/sales.csv?from=2027-01-01&to=2027-01-02", "/orders/../products", "/Coupons/", "/anything-new"]) await refused(staff.get(path));
    await refused(staff.post("/products", {}));
    await refused(staff.put("/settings", DEFAULTS));
    await refused(staff.post(`/variants/${pack.variantId}/stock`, { delta: 1, reason: "received", note: "" }));
    await refused(staff.post("/coupons", {}));
  });
});

describe("invoices", () => {
  test("numbers run without gaps, even when issued at once; incomplete details give a sample", async () => {
    const real = { ...DEFAULTS, cod: { enabled: true, feePaise: 0, maxOrderPaise: 500_000 }, seller };
    await api.put("/settings", real).expect(200);
    const taxed = { hsnCode: "21069099", gstPercent: 18 };
    const placed = await Promise.all([1, 2, 3, 4].map(() => buyWithCash(taxed)));
    const invoices = await db.invoice.findMany({ where: { orderId: { in: placed.map((p) => p.res.body.order.id) } }, orderBy: { sequence: "asc" } });
    expect(invoices.every((i) => i.series === "real" && /^ET\/\d\d-\d\d\/\d{5}$/.test(i.number))).toBe(true);
    expect(invoices.map((i) => i.sequence - invoices[0]!.sequence)).toEqual([0, 1, 2, 3]);

    const untaxed = await buyWithCash();
    expect((await db.invoice.findUniqueOrThrow({ where: { orderId: untaxed.res.body.order.id } })).number).toMatch(/^TEST\//);
  });

  test("the PDF opens for the shopper with the key, and for the admin", async () => {
    const { browser, res } = await buyWithCash({ hsnCode: "21069099", gstPercent: 18 });
    const { id, key } = res.body.order;
    const own = await browser.get(`/orders/${id}/invoice.pdf`, undefined, { "X-Order-Key": key }).expect(200);
    expect(own.headers["content-type"]).toBe("application/pdf");
    expect(own.headers["content-disposition"]).toMatch(/filename="?Easytive-ET-\d\d-\d\d-\d{5}\.pdf"?$/);
    expect(own.body.subarray(0, 5).toString()).toBe("%PDF-");
    await api.get(`/orders/${id}/invoice.pdf`).expect(200);
    await browser.get(`/orders/${id}/invoice.pdf`).expect(404);
  });

  test("an address typed on several lines prints on several lines", () => {
    expect(printableLines("12 MG Road\nKochi\r\n\nKerala ₹ ആ")).toEqual(["12 MG Road", "Kochi", "Kerala Rs.  ?"]);
  });

  test("its lines add up to what was paid, with delivery at the highest rate", () => {
    const item = { packName: "60 capsules", hsnCode: "2106", quantity: 1 };
    const order = { stateCode: "07", shippingPaise: 4_900, codFeePaise: 0, items: [{ ...item, name: "A", gstPercent: 5, unitPricePaise: 20_000, discountPaise: 1_000 }, { ...item, name: "B", gstPercent: 18, unitPricePaise: 30_000, discountPaise: 1_500 }] };
    const lines = invoiceLines(order, "32");
    expect(lines.map((l) => [l.name, l.percent, l.amountPaise])).toEqual([["A, 60 capsules", 5, 19_000], ["B, 60 capsules", 18, 28_500], ["Delivery", 18, 4_900]]);
    expect(lines.every((l) => l.cgstPaise === 0 && l.igstPaise > 0 && l.taxablePaise + l.igstPaise === l.amountPaise)).toBe(true);
  });
});

test("the order list goes back page by page, newest first", async () => {
  // More than a page, whatever ran before this. They belong to one made-up customer.
  const email = `pages-${crypto.randomUUID()}@test.local`;
  const { pack } = await buyWithCash();
  const like = await db.order.findFirstOrThrow({ where: { items: { some: { variantId: pack.variantId } } } });
  for (let i = 0; i < 21; i += 1) {
    const rest = { ...like, id: undefined, number: undefined };
    await db.order.create({ data: { ...rest, email } as never });
  }
  const list = async (page: number | string) => (await api.get(`/orders?${new URLSearchParams({ customer: email, page: String(page) })}`).expect(200)).body;
  const [first, second, past] = [await list(1), await list(2), await list(99)];
  expect([first.orders.length, second.orders.length, first.pages, first.total]).toEqual([20, 1, 2, 21]);
  expect(past).toEqual(second);
  const numbers = [...first.orders, ...second.orders].map((o: { number: string }) => Number(o.number.slice(2)));
  expect(numbers).toEqual([...new Set(numbers)].sort((a, b) => b - a));
  await api.get("/orders?page=0").expect(400);
  await api.get("/orders?filter=nope").expect(400);
  await api.get(`/orders/${crypto.randomUUID()}`).expect(404);
});
