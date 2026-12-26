import { afterAll, describe, expect, test } from "vitest";
import request from "supertest";
import { app, db, onSale, shopper, signUp, unique } from "./helpers.js";

afterAll(() => db.$disconnect());

const lines = (cart: { items: { variantId: string; quantity: number }[] }) => cart.items.map((i) => [i.variantId, i.quantity]);

describe("a guest's bag", () => {
  test("starts empty, without setting a cookie or making a row", async () => {
    const res = await shopper().get("/me").expect(200);
    expect(res.body).toEqual({ customer: null, wishlist: null, cart: { items: [], count: 0, subtotalPaise: 0, freeDelivery: { fromPaise: 99_900, remainingPaise: 99_900 } } });
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  test("keeps what was added, across requests, with today's prices", async () => {
    const [a, guest] = [await onSale({ pricePaise: 50_000 }), shopper()];
    const added = await guest.post("/cart/items", { variantId: a.variantId, quantity: 1 }).expect(200);
    expect(String(added.headers["set-cookie"])).toMatch(/easytive_bag=[A-Za-z0-9_-]{43};.*HttpOnly.*SameSite=Lax/i);
    await guest.post("/cart/items", { variantId: a.variantId, quantity: 1 }).expect(200);
    const { cart } = (await guest.get("/me")).body;
    expect(cart).toMatchObject({ count: 2, subtotalPaise: 100_000, freeDelivery: { remainingPaise: 0 } });
    expect(cart.items[0]).toMatchObject({ variantId: a.variantId, slug: a.slug, packName: "60 capsules", quantity: 2, pricePaise: 50_000, availability: "in_stock" });
    await db.productVariant.update({ where: { id: a.variantId }, data: { pricePaise: 40_000 } });
    expect((await guest.get("/me")).body.cart).toMatchObject({ subtotalPaise: 80_000, freeDelivery: { remainingPaise: 19_900 } });
  });

  test("is private to its cookie", async () => {
    const [a, guest] = [await onSale(), shopper()];
    await guest.post("/cart/items", { variantId: a.variantId, quantity: 1 }).expect(200);
    expect((await shopper().get("/me")).body.cart.items).toEqual([]);
    const forged = await request(app).get("/api/v1/me").set("Cookie", "easytive_bag=" + "A".repeat(43));
    expect(forged.body.cart.items).toEqual([]);
  });

  test("changes and removes a line; removing and adding again starts from one", async () => {
    const [a, guest] = [await onSale(), shopper()];
    await guest.post("/cart/items", { variantId: a.variantId, quantity: 3 });
    expect(lines((await guest.put(`/cart/items/${a.variantId}`, { quantity: 5 }).expect(200)).body.cart)).toEqual([[a.variantId, 5]]);
    expect(lines((await guest.put(`/cart/items/${a.variantId}`, { quantity: 0 }).expect(200)).body.cart)).toEqual([]);
    expect(lines((await guest.post("/cart/items", { variantId: a.variantId, quantity: 1 })).body.cart)).toEqual([[a.variantId, 1]]);
  });
});

describe("stock and limits", () => {
  test("a sold-out, hidden or unknown pack cannot be added", async () => {
    const [soldOut, hidden, guest] = [await onSale({ stock: 0 }), await onSale({ isLive: false }), shopper()];
    expect((await guest.post("/cart/items", { variantId: soldOut.variantId, quantity: 1 }).expect(409)).body.error.code).toBe("sold_out");
    await guest.post("/cart/items", { variantId: hidden.variantId, quantity: 1 }).expect(404);
    await guest.post("/cart/items", { variantId: crypto.randomUUID(), quantity: 1 }).expect(404);
    for (const quantity of [0, -1, 1.5, 11, "2"]) await guest.post("/cart/items", { variantId: soldOut.variantId, quantity }).expect(400);
  });

  test("no more than the stock, and no more than ten", async () => {
    const [few, many, guest] = [await onSale({ stock: 3 }), await onSale({ stock: 50 }), shopper()];
    await guest.post("/cart/items", { variantId: few.variantId, quantity: 2 }).expect(200);
    const refused = await guest.post("/cart/items", { variantId: few.variantId, quantity: 2 }).expect(409);
    expect(refused.body.error).toMatchObject({ code: "quantity_limit", message: "You can have up to 3 of these." });
    await guest.put(`/cart/items/${few.variantId}`, { quantity: 4 }).expect(409);
    await guest.post("/cart/items", { variantId: many.variantId, quantity: 10 }).expect(200);
    await guest.post("/cart/items", { variantId: many.variantId, quantity: 1 }).expect(409);
    expect(lines((await guest.get("/me")).body.cart)).toEqual([[few.variantId, 2], [many.variantId, 10]]);
  });

  test("ten clicks at once never pass the limit", async () => {
    const [a, guest] = [await onSale({ stock: 4 }), shopper()];
    await guest.post("/cart/items", { variantId: a.variantId, quantity: 1 });
    const results = await Promise.all(Array.from({ length: 10 }, () => guest.post("/cart/items", { variantId: a.variantId, quantity: 1 })));
    expect(results.filter((r) => r.status === 200)).toHaveLength(3);
    expect(lines((await guest.get("/me")).body.cart)).toEqual([[a.variantId, 4]]);
  });

  test("stock that falls later lowers the line; sold-out and deleted lines stay, unpaid", async () => {
    const [a, b, c, guest] = [await onSale({ pricePaise: 10_000 }), await onSale(), await onSale(), shopper()];
    for (const p of [a, b, c]) await guest.post("/cart/items", { variantId: p.variantId, quantity: 5 }).expect(200);
    await a.setStock(2);
    await b.setStock(0);
    await c.remove();
    const { cart } = (await guest.get("/me")).body;
    expect(cart.items).toMatchObject([
      { variantId: a.variantId, quantity: 2, wanted: 5, availability: "low" },
      { variantId: b.variantId, quantity: 0, wanted: 5, availability: "sold_out" },
      { variantId: c.variantId, quantity: 0, wanted: 5, availability: "sold_out" },
    ]);
    expect(cart).toMatchObject({ count: 2, subtotalPaise: 20_000 });
    // A line that can no longer be bought can still be taken out.
    expect((await guest.put(`/cart/items/${c.variantId}`, { quantity: 0 }).expect(200)).body.cart.items).toHaveLength(2);
  });
});

describe("signing in", () => {
  test("adds the guest's bag to the account's, up to ten, once", async () => {
    const [both, mine, theirs] = [await onSale(), await onSale(), await onSale()];
    const { browser, email } = await signUp();
    await browser.post("/cart/items", { variantId: both.variantId, quantity: 7 }).expect(200);
    await browser.post("/cart/items", { variantId: mine.variantId, quantity: 1 }).expect(200);

    const other = shopper();
    await other.post("/cart/items", { variantId: both.variantId, quantity: 6 }).expect(200);
    await other.post("/cart/items", { variantId: theirs.variantId, quantity: 2 }).expect(200);
    const signedIn = await other.post("/auth/sign-in", { email, password: "a good long password" }).expect(200);
    const merged = [[both.variantId, 10], [mine.variantId, 1], [theirs.variantId, 2]];
    expect(lines(signedIn.body.cart).sort()).toEqual([...merged].sort());

    // Signing in again changes nothing, and the first browser sees the same bag.
    await other.post("/auth/sign-in", { email, password: "a good long password" }).expect(200);
    expect(lines((await browser.get("/me")).body.cart).sort()).toEqual([...merged].sort());
  });

  test("signing out leaves the bag with the account, not on the device", async () => {
    const [a, { browser, email }] = [await onSale(), await signUp()];
    await browser.post("/cart/items", { variantId: a.variantId, quantity: 1 }).expect(200);
    expect((await browser.post("/auth/sign-out").expect(200)).body).toMatchObject({ customer: null, cart: { items: [] } });
    expect(lines((await browser.post("/auth/sign-in", { email, password: "a good long password" })).body.cart)).toEqual([[a.variantId, 1]]);
  });

  test("a line removed from the account's bag is not counted when merging", async () => {
    const [a, { browser, email }] = [await onSale(), await signUp()];
    await browser.post("/cart/items", { variantId: a.variantId, quantity: 4 });
    await browser.put(`/cart/items/${a.variantId}`, { quantity: 0 });
    const guest = shopper();
    await guest.post("/cart/items", { variantId: a.variantId, quantity: 1 });
    expect(lines((await guest.post("/auth/sign-in", { email, password: "a good long password" })).body.cart)).toEqual([[a.variantId, 1]]);
  });
});

test("the free-delivery amount is a setting", async () => {
  await db.storeSetting.upsert({ where: { key: "delivery" }, create: { key: "delivery", value: { freeFromPaise: 150_000 } }, update: { value: { freeFromPaise: 150_000 }, isActive: true } });
  try {
    expect((await shopper().get("/me")).body.cart.freeDelivery.fromPaise).toBe(150_000);
  } finally {
    await db.storeSetting.update({ where: { key: "delivery" }, data: { isActive: false } });
  }
});

describe("wishlist", () => {
  test("a guest is asked to sign in; the browser keeps theirs", async () => {
    await shopper().put(`/wishlist/${unique("x")}`).expect(401);
  });

  test("an account's is kept, merged and changed", async () => {
    const [a, b, hidden, { browser }] = [await onSale(), await onSale(), await onSale({ isLive: false }), await signUp()];
    expect((await browser.put(`/wishlist/${a.slug}`).expect(200)).body).toEqual({ wishlist: [a.slug] });
    // What the browser had saved as a guest; unknown and hidden ones are skipped.
    const merged = await browser.post("/wishlist", { slugs: [a.slug, b.slug, hidden.slug, "gone"] }).expect(200);
    expect(merged.body.wishlist.sort()).toEqual([a.slug, b.slug].sort());
    expect((await browser.delete(`/wishlist/${a.slug}`).expect(200)).body).toEqual({ wishlist: [b.slug] });
    expect((await browser.put(`/wishlist/${a.slug}`)).body.wishlist).toHaveLength(2);
    expect((await browser.get("/me")).body.wishlist).toHaveLength(2);
    await browser.put("/wishlist/gone").expect(404);
  });
});
