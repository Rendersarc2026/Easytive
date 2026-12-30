import { randomBytes, randomInt } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { csv } from "../src/modules/reports/reports.js";
import { admin, adminSession, bank, db, newEmail, onSale, outbox, PASSWORD, shopper, signUp, unique, type Shopper } from "./helpers.js";
import { settle } from "../src/modules/orders/settle.js";

let api: ReturnType<typeof admin>;
beforeAll(async () => void (api = admin((await adminSession()).token)));
afterAll(() => db.$disconnect());

const address = { fullName: "Asha Nair", phone: "9876543210", line1: "12 Lake Road", line2: "", city: "Kochi", stateCode: "32", pincode: "682001" };
async function paid({ email = newEmail(), browser = shopper(), quantity = 1, name = "Asha Nair", pack }: { email?: string; browser?: Shopper; quantity?: number; name?: string; pack?: Awaited<ReturnType<typeof onSale>> } = {}) {
  const sold = pack ?? (await onSale({ pricePaise: 40_000, hsnCode: "21069099", gstPercent: 18 }));
  await browser.post("/cart/items", { variantId: sold.variantId, quantity }).expect(200);
  const { totals, cart } = (await browser.post("/checkout/quote", { method: "razorpay", couponCode: "", pincode: "" })).body;
  const { body } = await browser.post("/checkout", { requestId: randomBytes(16).toString("hex"), expectedCount: cart.count, email, address: { ...address, fullName: name }, saveAddress: false, method: "razorpay", couponCode: "", expectedTotalPaise: totals.totalPaise }).expect(201);
  expect(await settle(db, bank.pay(body.payment.orderId))).toBe("confirmed");
  return { id: body.order.id as string, number: body.order.number as string, email, pack: sold };
}
/** A day no other test uses: the test database is shared, and kept between runs. */
const someDay = () => new Date(Date.UTC(1971, 0, 1 + randomInt(18_000))).toISOString().slice(0, 10);
const confirmAt = (id: string, at: string) => db.order.update({ where: { id }, data: { confirmedAt: new Date(at) } });

describe("customers", () => {
  test("one line for each email address: guests from their orders, accounts even without any", async () => {
    const { email, browser } = await signUp();
    const find = async (q: string) => (await api.get(`/customers?${new URLSearchParams({ q })}`).expect(200)).body.customers;
    expect(await find(email)).toMatchObject([{ email, name: "Asha", hasAccount: true, orders: 0, spentPaise: 0, lastOrderAt: null }]);
    const first = await paid({ email, browser });
    await paid({ email, browser });
    await api.post(`/orders/${first.id}/step`, { action: "cancel", from: "confirmed", reason: "Test" }).expect(200);
    // The cancelled one brought in nothing.
    expect(await find(email.toUpperCase())).toMatchObject([{ email, orders: 1, spentPaise: 44_900 }]);

    const name = unique("Guest");
    const guest = await paid({ name });
    expect(await find(name)).toMatchObject([{ email: guest.email, name, hasAccount: false, orders: 1 }]);
    const theirs = (await api.get(`/orders?${new URLSearchParams({ customer: guest.email })}`).expect(200)).body.orders;
    expect(theirs.map((o: { id: string }) => o.id)).toEqual([guest.id]);
    expect((await api.get(`/orders?${new URLSearchParams({ customer: guest.email.slice(1) })}`)).body.orders).toEqual([]);
  });

  test("comes in pages, with none missed or shown twice", async () => {
    const name = unique("Pages");
    await db.customer.createMany({ data: Array.from({ length: 21 }, () => ({ email: newEmail(), name, passwordHash: "x" })) });
    const list = async (page: number) => (await api.get(`/customers?${new URLSearchParams({ q: name, page: String(page) })}`).expect(200)).body;
    const [first, second, past] = [await list(1), await list(2), await list(99_999)];
    expect([first.customers.length, second.customers.length, first.pages, first.total]).toEqual([20, 1, 2, 21]);
    expect(past).toEqual(second);
    expect(new Set([...first.customers, ...second.customers].map((c: { email: string }) => c.email)).size).toBe(21);
    expect(await list(1)).toMatchObject({ page: 1 });
    await api.get("/customers?page=0").expect(400);
  });
});

describe("blocking a customer", () => {
  const block = (email: string, blocked: boolean) => api.put("/customers/block", { email, blocked });

  test("signs them out, refuses sign-in, links and orders, and keeps what they ordered; unblocking undoes it", async () => {
    const { email, browser } = await signUp();
    const order = await paid({ email, browser });
    const pack = await onSale();
    await browser.post("/cart/items", { variantId: pack.variantId, quantity: 1 }).expect(200);
    await block(email.toUpperCase(), true).expect(204);
    expect((await browser.get("/me").expect(200)).body.customer).toBeNull();
    expect((await browser.post("/auth/sign-in", { email, password: PASSWORD }).expect(403)).body.error.code).toBe("blocked");
    expect((await browser.post("/auth/sign-in", { email, password: "not the password" }).expect(401)).body.error.code).toBe("wrong_details");
    const sent = outbox.length;
    await browser.post("/auth/reset", { email }).expect(202);
    expect(outbox.length).toBe(sent);
    const row = async () => (await api.get(`/customers?${new URLSearchParams({ q: email })}`).expect(200)).body.customers[0];
    expect(await row()).toMatchObject({ isBlocked: true, orders: 1 });
    await api.get(`/orders/${order.id}`).expect(200);
    await expect(paid({ email })).rejects.toThrow(/403/);

    await block(email, false).expect(204);
    expect(await row()).toMatchObject({ isBlocked: false });
    await browser.post("/auth/sign-in", { email, password: PASSWORD }).expect(200);
    await paid({ email });
  }, 20_000);

  test("works for a guest, not for an address nobody has used, and only for owners", async () => {
    const { email } = await paid();
    await block(email, true).expect(204);
    await expect(paid({ email })).rejects.toThrow(/403/);
    await block(newEmail(), true).expect(404);
    const staff = admin((await adminSession({ access: "staff" })).token);
    await staff.put("/customers/block", { email, blocked: false }).expect(403);
  });
});

describe("sales", () => {
  test("counts by the day in India, leaves cancelled ones out, and the parts add up", async () => {
    const day = someDay();
    const at = (time: string) => new Date(`${day}T${time}+05:30`).toISOString();
    const [first, last, before, cancelled] = [await paid({ quantity: 2 }), await paid(), await paid(), await paid()];
    await Promise.all([confirmAt(first.id, at("00:00:00")), confirmAt(last.id, at("23:59:59")), confirmAt(before.id, new Date(Date.parse(at("00:00:00")) - 1000).toISOString()), confirmAt(cancelled.id, at("12:00:00"))]);
    await api.post(`/orders/${cancelled.id}/step`, { action: "cancel", from: "confirmed", reason: "Test" }).expect(200);
    const { sales } = (await api.get(`/sales?from=${day}&to=${day}`).expect(200)).body;
    expect(sales).toMatchObject({ orders: 2, salesPaise: 84_900 + 44_900, shippingPaise: 9_800, onlinePaise: 129_800, cashPaise: 0, cancelledOrders: 1, cancelledPaise: 44_900 });
    expect(sales.days).toEqual({ rows: [{ day, orders: 2, paise: 129_800 }], page: 1, size: 20, pages: 1, total: 1 });
    const goods = sales.products.rows.reduce((sum: number, p: { paise: number }) => sum + p.paise, 0);
    expect(goods + sales.shippingPaise + sales.cashFeePaise).toBe(sales.salesPaise);
  });

  test("days and products each have their own pages", async () => {
    const { id } = await paid();
    const like = { ...(await db.order.findUniqueOrThrow({ where: { id } })), id: undefined, number: undefined };
    // Long before the days the other tests use.
    const first = Date.UTC(1900, 0, 1 + randomInt(20_000));
    const day = (n: number) => new Date(first + n * 86_400_000).toISOString().slice(0, 10);
    const made: string[] = [];
    for (let n = 0; n < 21; n += 1) made.push((await db.order.create({ data: { ...like, confirmedAt: new Date(`${day(n)}T10:00:00+05:30`) } as never })).id);
    const get = async (more: string) => (await api.get(`/sales?from=${day(0)}&to=${day(20)}${more}`).expect(200)).body.sales;
    const [one, two] = [await get(""), await get("&daysPage=2&productsPage=9")];
    await db.order.updateMany({ where: { id: { in: made } }, data: { isActive: false } });
    expect(one.days).toMatchObject({ page: 1, pages: 2, total: 21 });
    expect([...one.days.rows, ...two.days.rows].map((d: { day: string }) => d.day)).toEqual(Array.from({ length: 21 }, (_, n) => day(20 - n)));
    expect(two.orders).toBe(21);
    expect(two.products).toEqual({ rows: [], page: 1, size: 20, pages: 1, total: 0 });
  });

  test("the accountant's file has every invoice line with its tax, cancelled ones marked", async () => {
    const day = someDay();
    const name = '=HYPERLINK("x")';
    const [kept, gone] = [await paid({ quantity: 2, name }), await paid()];
    for (const o of [kept, gone]) await confirmAt(o.id, new Date(`${day}T10:00:00+05:30`).toISOString());
    await api.post(`/orders/${gone.id}/step`, { action: "cancel", from: "confirmed", reason: "Test" }).expect(200);
    const res = await api.get(`/sales.csv?from=${day}&to=${day}`).expect(200);
    expect(res.headers["content-type"]).toMatch(/^text\/csv/);
    expect(res.headers["content-disposition"]).toContain(`easytive-sales-${day}-to-${day}.csv`);
    const lines = res.text.replace("\uFEFF", "").trim().split("\r\n");
    // Goods and delivery for each order, under one heading row.
    expect(lines).toHaveLength(5);
    expect(lines[1]).toContain(`"'=HYPERLINK(""x"")"`);
    // Rs. 800 with 18% inside: 677.96 and two halves of 61.02.
    expect(lines[1]).toContain(",21069099,2,18,800.00,0.00,677.96,61.02,61.02,0.00,800.00");
    expect(lines.filter((l) => l.includes(gone.number)).every((l) => l.includes("Cancelled"))).toBe(true);
  });

  test("a wrong or endless period is refused, and only staff may ask", async () => {
    await api.get("/sales?from=2027-02-01&to=2027-01-31").expect(400);
    await api.get("/sales?from=2020-01-01&to=2027-01-31").expect(400);
    await api.get("/sales?from=2027-02-30&to=2027-03-31").expect(400);
    for (const path of ["/admin/customers", "/admin/sales?from=2027-01-01&to=2027-01-31", "/admin/sales.csv?from=2027-01-01&to=2027-01-31"]) await shopper().get(path).expect(401);
  });
});

test("a cell can't start a formula, break the row or lose its quotes", () => {
  expect(csv([["a,b", 'say "hi"', "two\nlines", "-1+2", "@x", "+91", "plain", ""]])).toBe(`\uFEFF"a,b","say ""hi""","two\nlines",'-1+2,'@x,'+91,plain,\r\n`);
});
