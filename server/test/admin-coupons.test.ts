import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { admin, adminSession, db, newEmail, onSale, shopper, unique } from "./helpers.js";

let api: ReturnType<typeof admin>;
beforeAll(async () => void (api = admin((await adminSession()).token)));
afterAll(() => db.$disconnect());

const code = () => unique("C").replace("-", "").toUpperCase();
const input = (over: object = {}) => ({ code: code(), kind: "percent", value: 10, minSubtotalPaise: 0, maxDiscountPaise: null, startsAt: null, endsAt: null, maxUses: null, maxUsesPerEmail: null, isActive: true, ...over });
const address = { fullName: "Asha Nair", phone: "9876543210", line1: "12 Lake Road", line2: "", city: "Kochi", stateCode: "32", pincode: "682001" };

async function buy(couponCode: string, over: { email?: string; address?: object } = {}) {
  const [pack, browser] = [await onSale({ pricePaise: 50_000 }), shopper()];
  await browser.post("/cart/items", { variantId: pack.variantId, quantity: 1 }).expect(200);
  const quote = (await browser.post("/checkout/quote", { method: "razorpay", couponCode, pincode: "" })).body;
  const send = () => browser.post("/checkout", { requestId: randomBytes(16).toString("hex"), expectedCount: 1, email: newEmail(), saveAddress: false, method: "razorpay", couponCode, expectedTotalPaise: quote.totals.totalPaise, ...over, address: { ...address, ...over.address } });
  return { quote, send };
}

describe("coupons in the admin", () => {
  test("one made here works at checkout, is counted once paid for, and stops when switched off", async () => {
    const body = input();
    const { coupon } = (await api.post("/coupons", body).expect(201)).body;
    expect(coupon).toMatchObject({ code: body.code, value: 10, uses: 0, givenPaise: 0 });
    const { send } = await buy(body.code);
    const { id } = (await send().expect(201)).body.order;
    const find = async () => (await api.get(`/coupons/${coupon.id}`).expect(200)).body.coupon;
    expect(await find()).toMatchObject({ uses: 0 });
    await db.order.update({ where: { id }, data: { status: "confirmed", confirmedAt: new Date() } });
    expect(await find()).toMatchObject({ uses: 1, givenPaise: 5_000 });

    await api.put(`/coupons/${coupon.id}`, { ...body, code: undefined, isActive: false }).expect(200);
    expect((await buy(body.code)).quote.coupon.problem).toBe("That code isn’t valid.");
    expect(await find()).toMatchObject({ isActive: false, uses: 1 });
  });

  test("are listed a page at a time", async () => {
    await db.coupon.createMany({ data: Array.from({ length: 21 }, () => input({ isActive: false })) as never });
    const list = async (page: number) => (await api.get(`/coupons?page=${page}`).expect(200)).body;
    const [first, second] = [await list(1), await list(2)];
    expect([first.coupons.length, first.page, second.page]).toEqual([20, 1, 2]);
    expect(second.coupons.length).toBeGreaterThan(0);
    expect(first.total).toBeGreaterThan(20);
    await api.get("/coupons?page=x").expect(400);
    await api.get(`/coupons/${crypto.randomUUID()}`).expect(404);
  });

  test("a code is used once, whatever became of the first; bad values are refused by field", async () => {
    const taken = input({ isActive: false });
    await api.post("/coupons", taken).expect(201);
    expect((await api.post("/coupons", taken).expect(409)).body.error.code).toBe("code_taken");
    const bad = async (over: object) => (await api.post("/coupons", input(over)).expect(400)).body.error.details[0].path;
    expect(await bad({ code: "a b" })).toBe("body.code");
    expect(await bad({ value: 101 })).toBe("body.value");
    expect(await bad({ value: 0 })).toBe("body.value");
    expect(await bad({ kind: "fixed", value: 5_000, maxDiscountPaise: 100 })).toBe("body.maxDiscountPaise");
    expect(await bad({ startsAt: "2027-01-02T00:00:00.000Z", endsAt: "2027-01-02T00:00:00.000Z" })).toBe("body.endsAt");
    expect(await bad({ maxUses: 0 })).toBe("body.maxUses");
  });

  test("only for staff", async () => {
    await shopper().get("/admin/coupons").expect(401);
    await shopper().post("/admin/coupons", input()).expect(401);
  });
});

describe("finding an order", () => {
  test("by number, name, email or phone, within the chosen status", async () => {
    const [name, email, phone] = [unique("Zoya"), newEmail(), `9${String(Date.now()).slice(-9)}`];
    const { send } = await buy("", { email, address: { fullName: `${name} Khan`, phone } });
    const { id, number } = (await send().expect(201)).body.order;
    const found = async (q: string, filter = "") => (await api.get(`/orders?${new URLSearchParams({ q, ...(filter && { filter }) })}`).expect(200)).body.orders.map((o: { id: string }) => o.id);
    const digits = String(number).replace("ET", "");
    for (const q of [`ET${digits}`, `et ${digits}`, digits, `#${digits}`, name.toUpperCase(), `${name}  khan`, email.slice(0, 16), phone, `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`, `0${phone}`]) expect(await found(q), q).toContain(id);
    expect(await found(name, "pending")).toEqual([id]);
    expect(await found(name, "delivered")).toEqual([]);
    for (const q of ["%", "_", "nobody at all", "99999999999999999999"]) expect(await found(q), q).not.toContain(id);
  });
});

test("a coupon is switched on and off without touching its rules", async () => {
  const code = `SW${Date.now()}`;
  const rules = { kind: "percent", value: 15, minSubtotalPaise: 500_00, maxDiscountPaise: null, startsAt: null, endsAt: null, maxUses: 9, maxUsesPerEmail: 1 };
  const { coupon } = (await api.post("/coupons", { code, ...rules, isActive: true }).expect(201)).body;
  await api.put(`/coupons/${coupon.id}/on`, { isActive: false }).expect(204);
  expect((await api.get(`/coupons/${coupon.id}`).expect(200)).body.coupon).toMatchObject({ code, ...rules, isActive: false });
  await api.put(`/coupons/${coupon.id}/on`, { isActive: true }).expect(204);
  expect((await api.get(`/coupons/${coupon.id}`).expect(200)).body.coupon.isActive).toBe(true);
  await api.put("/coupons/00000000-0000-4000-8000-000000000000/on", { isActive: true }).expect(404);
});
