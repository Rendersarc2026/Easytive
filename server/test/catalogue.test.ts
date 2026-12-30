import request from "supertest";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { admin, adminSession, app, db, productInput, unique } from "./helpers.js";

let api: ReturnType<typeof admin>;
let userId: string;
beforeAll(async () => {
  const session = await adminSession();
  api = admin(session.token);
  userId = session.userId;
});
afterAll(() => db.$disconnect());

const shopPage = async (query: Record<string, string>) => (await request(app).get(`/api/v1/products?${new URLSearchParams(query)}`).expect(200)).body as { products: { slug: string; availability: string; name: string; fromPaise: number; pricesVary: boolean }[]; page: number; pages: number; total: number };
/** Looked up by address: the shop is in pages, and other tests add to it. */
const listed = async (slug: string) => (await shopPage({ slugs: slug })).products;
const publicOne = (slug: string) => request(app).get(`/api/v1/products/${slug}`);

async function create(over: Record<string, unknown> = {}) {
  const res = await api.post("/products", productInput(over));
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.product as { id: string; slug: string; variants: { id: string; sku: string }[] };
}
const stock = (variantId: string, delta: number, reason = "received") => api.post(`/variants/${variantId}/stock`, { delta, reason, note: "test" });

describe("a product added in admin", () => {
  test("appears in the shop, sold out until stock is added", async () => {
    const p = await create();
    expect((await listed(p.slug)).find((x) => x.slug === p.slug)).toMatchObject({ availability: "sold_out" });
    await stock(p.variants[0]!.id, 50);
    expect((await listed(p.slug)).find((x) => x.slug === p.slug)).toMatchObject({ availability: "in_stock" });
  });

  test("shows its details, but never the stock count or internal fields", async () => {
    const p = await create();
    await stock(p.variants[0]!.id, 4321);
    const res = await publicOne(p.slug);
    expect(res.status).toBe(200);
    expect(res.body.product).toMatchObject({
      descriptor: "Night Rest Support",
      category: { name: "Test category" },
      ingredients: [{ name: "Magnesium glycinate", dose: "200 mg" }],
      variants: [{ name: "60 capsules", pricePaise: 99900, mrpPaise: 119900, availability: "in_stock" }],
    });
    expect(res.text).not.toMatch(/4321|lowStock|updatedBy|isActive|isLive/);
  });

  test("says when few are left", async () => {
    const p = await create();
    await stock(p.variants[0]!.id, 5);
    expect((await publicOne(p.slug)).body.product.availability).toBe("low");
  });

  test("stays hidden while it is a draft", async () => {
    const p = await create({ isLive: false });
    expect((await publicOne(p.slug)).status).toBe(404);
    expect((await listed(p.slug)).some((x) => x.slug === p.slug)).toBe(false);
  });

  test("disappears when deleted, and the row is kept", async () => {
    const p = await create();
    expect((await api.delete(`/products/${p.id}`)).status).toBe(204);
    expect((await publicOne(p.slug)).status).toBe(404);
    expect((await api.get(`/products/${p.id}`)).status).toBe(404);
    expect(await db.product.findUnique({ where: { id: p.id } })).toMatchObject({ isActive: false, updatedBy: userId });
  });
});

describe("editing", () => {
  test("changes the product but not its address", async () => {
    const p = await create();
    const name = unique("Renamed");
    const body = productInput({ name, variants: [{ ...productInput().variants[0], id: p.variants[0]!.id, sku: p.variants[0]!.sku, pricePaise: 50000 }] });
    expect((await api.put(`/products/${p.id}`, body)).status).toBe(200);
    const { product } = (await publicOne(p.slug)).body;
    expect(product.name).toBe(name);
    expect(product.variants[0].pricePaise).toBe(50000);
  });

  test("adds a pack and removes one that was left out, keeping stock of the rest", async () => {
    const p = await create();
    const [first] = p.variants;
    await stock(first!.id, 20);
    const base = productInput().variants[0]!;
    const body = productInput({ variants: [{ ...base, id: first!.id, sku: first!.sku }, { ...base, sku: unique("SKU").toUpperCase(), name: "120 capsules" }] });
    const saved = (await api.put(`/products/${p.id}`, body)).body.product;
    expect(saved.variants.map((v: { name: string; stock: number }) => [v.name, v.stock])).toEqual([["60 capsules", 20], ["120 capsules", 0]]);
    const only = productInput({ variants: [{ ...base, id: saved.variants[1].id, sku: saved.variants[1].sku, name: "120 capsules" }] });
    expect((await api.put(`/products/${p.id}`, only)).body.product.variants).toHaveLength(1);
  });

  test("cannot take over another product's pack", async () => {
    const [a, b] = [await create(), await create()];
    const body = productInput({ variants: [{ ...productInput().variants[0], id: b.variants[0]!.id }] });
    expect((await api.put(`/products/${a.id}`, body)).status).toBe(400);
  });

  test("two products with the same name get different addresses", async () => {
    const name = unique("Same name");
    const [a, b] = [await create({ name }), await create({ name })];
    expect(b.slug).toBe(`${a.slug}-2`);
  });

  test("a SKU already in use is a 409 that says so", async () => {
    const p = await create();
    const res = await api.post("/products", productInput({ variants: [{ ...productInput().variants[0], sku: p.variants[0]!.sku }] }));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("sku_taken");
  });
});

describe("bad input is refused", () => {
  const variant = productInput().variants[0]!;
  test.each([
    ["no name", { name: " " }],
    ["no packs", { variants: [] }],
    ["price above MRP", { variants: [{ ...variant, pricePaise: 200, mrpPaise: 100 }] }],
    ["free product", { variants: [{ ...variant, pricePaise: 0 }] }],
    ["fractional paise", { variants: [{ ...variant, pricePaise: 99.5 }] }],
    ["stock set directly", { variants: [{ ...variant, stock: 10 }] }],
    ["malformed HSN", { hsnCode: "21A" }],
    ["malformed FSSAI licence", { fssaiLicence: "123" }],
    ["the same SKU twice", { variants: [variant, variant] }],
  ])("%s", async (_name, over) => {
    expect((await api.post("/products", productInput(over))).status).toBe(400);
  });
});

describe("stock", () => {
  test("every change is recorded with who and why", async () => {
    const v = (await create()).variants[0]!;
    await stock(v.id, 30);
    const res = await stock(v.id, -4, "damaged");
    expect(res.body).toEqual({ stock: 26 });
    const rows = await db.stockMovement.findMany({ where: { variantId: v.id }, orderBy: { createdAt: "asc" } });
    expect(rows.map((r) => [r.delta, r.stockAfter, r.reason, r.actorId])).toEqual([[30, 30, "received", userId], [-4, 26, "damaged", userId]]);
  });

  test("cannot go below zero, and a refused change leaves no record", async () => {
    const v = (await create()).variants[0]!;
    await stock(v.id, 3);
    const res = await stock(v.id, -4, "correction");
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("not_enough_stock");
    expect(await db.stockMovement.count({ where: { variantId: v.id } })).toBe(1);
  });

  test("ten people removing the last five at once: five succeed", async () => {
    const v = (await create()).variants[0]!;
    await stock(v.id, 5);
    const results = await Promise.all(Array.from({ length: 10 }, () => stock(v.id, -1, "damaged")));
    expect(results.filter((r) => r.status === 200)).toHaveLength(5);
    expect((await db.productVariant.findUniqueOrThrow({ where: { id: v.id } })).stock).toBe(0);
  });

  test("zero, unknown reasons and unknown packs are refused", async () => {
    const v = (await create()).variants[0]!;
    expect((await stock(v.id, 0)).status).toBe(400);
    expect((await stock(v.id, 1, "gift")).status).toBe(400);
    expect((await stock("0197f000-0000-7000-8000-000000000000", 1)).status).toBe(404);
  });
});

describe("photos", () => {
  const key = "uploads/2026/b9f2d2da-1939-4799-813a-59dec2678cc6.jpg";
  test("are added and removed", async () => {
    const p = await create();
    const added = await api.post(`/products/${p.id}/images`, { mediaKey: key, alt: "A jar" });
    expect(added.status).toBe(201);
    expect((await publicOne(p.slug)).body.product.images).toEqual([{ src: `/media/${key}`, alt: "A jar" }]);
    expect((await api.delete(`/images/${added.body.image.id}`)).status).toBe(204);
    expect((await publicOne(p.slug)).body.product.images).toEqual([]);
  });

  test("must be a file this site stores", async () => {
    const p = await create();
    for (const mediaKey of ["https://evil.example/a.jpg", "../secret.jpg", key.replace(".jpg", ".mp4")]) {
      expect((await api.post(`/products/${p.id}/images`, { mediaKey, alt: "" })).status).toBe(400);
    }
  });
});

describe("stock history", () => {
  test("lists a product's changes, newest first, with who made them", async () => {
    const { token, userId } = await adminSession();
    const product = (await admin(token).post("/products", productInput())).body.product;
    const id = product.variants[0].id;
    await admin(token).post(`/variants/${id}/stock`, { delta: 10, reason: "received", note: "Batch 7" }).expect(200);
    await admin(token).post(`/variants/${id}/stock`, { delta: -2, reason: "damaged", note: "" }).expect(200);
    const { body } = await admin(token).get(`/products/${product.id}/stock`).expect(200);
    const [{ email }] = await db.$queryRaw<[{ email: string }]>`select email from easytive.admin_users where id = ${userId}::uuid`;
    expect(body.movements).toMatchObject([
      { pack: "60 capsules", delta: -2, stockAfter: 8, reason: "damaged", note: "", by: email },
      { pack: "60 capsules", delta: 10, stockAfter: 10, reason: "received", note: "Batch 7", by: email },
    ]);
    expect(Date.parse(body.movements[0].createdAt)).toBeGreaterThan(Date.now() - 60_000);
  });

  test("comes a page at a time", async () => {
    const { token } = await adminSession();
    const product = (await admin(token).post("/products", productInput())).body.product;
    await db.stockMovement.createMany({ data: Array.from({ length: 21 }, (_, n) => ({ variantId: product.variants[0].id, delta: 1, stockAfter: n + 1, reason: "received" })) });
    const list = async (page: number) => (await admin(token).get(`/products/${product.id}/stock?page=${page}`).expect(200)).body;
    const [first, second] = [await list(1), await list(2)];
    expect([first.movements.length, second.movements.length, first.total]).toEqual([20, 1, 21]);
    expect(new Set([...first.movements, ...second.movements].map((m: { id: string }) => m.id)).size).toBe(21);
  });

  test("is for admins only, and 404 for an unknown product", async () => {
    const { token } = await adminSession();
    await admin("A".repeat(43)).get(`/products/${crypto.randomUUID()}/stock`).expect(401);
    await admin(token).get(`/products/${crypto.randomUUID()}/stock`).expect(404);
  });
});

test("the admin's products come a page at a time, with the packs running out", async () => {
  const api = admin((await adminSession()).token);
  const category = unique("Category");
  // New packs start with no stock.
  await Promise.all(Array.from({ length: 21 }, () => api.post("/products", productInput({ category })).expect(201)));
  const { products, ...rest } = (await api.get("/products").expect(200)).body;
  expect(products.length).toBe(20);
  expect(rest).toMatchObject({ page: 1, pages: Math.ceil(rest.total / 20) });
  expect(rest.showing).toBeLessThanOrEqual(rest.total);
  expect(rest.low.length).toBe(10);
  expect(rest.low[0].stock).toBe(0);
  expect(rest.lowTotal).toBeGreaterThanOrEqual(21);
  expect((await api.get("/products?page=99999").expect(200)).body.products.length).toBeGreaterThan(0);
  expect((await api.get("/categories").expect(200)).body.categories.filter((c: string) => c === category)).toEqual([category]);
});

describe("the shop's list", () => {
  test("searches names, descriptors, categories and ingredients, whatever the case, dashes and order", async () => {
    const word = unique("Zeb").replace("-", "");
    const [tea, salt] = [await create({ name: `${word} Tea`, descriptor: "Urinary Tract Support", ingredients: [{ name: "D-Mannose", dose: "" }] }), await create({ name: `${word} Salt`, category: `${word} minerals` })];
    const find = async (q: string) => (await shopPage({ q })).products.map((p) => p.slug);
    expect(await find(word)).toEqual([tea.slug, salt.slug]);
    expect(await find(`support ${word.toUpperCase()} d mannose`)).toEqual([tea.slug]);
    expect(await find(`minerals, ${word}!`)).toEqual([salt.slug]);
    expect(await find(`${word} zinc`)).toEqual([]);
    expect(await find(`${word}%`)).toEqual([tea.slug, salt.slug]);
    expect((await shopPage({ q: "--" })).total).toBeGreaterThan(1);
  });

  test("filters by category, sorts by the lowest price, and leaves out drafts and long details", async () => {
    const category = unique("Shelf");
    const pack = (pricePaise: number) => ({ sku: unique("SKU").toUpperCase(), name: "Pack", pricePaise, mrpPaise: 900_00, lowStockAt: 1, weightGrams: null });
    const [mid, low, high] = [await create({ category, variants: [pack(300_00)] }), await create({ category, variants: [pack(500_00), pack(100_00)] }), await create({ category, variants: [pack(700_00)] })];
    await create({ category, isLive: false });
    const slug = category.toLowerCase();
    const of = async (sort: string) => (await shopPage({ category: slug, sort })).products;
    expect((await of("featured")).map((p) => p.slug)).toEqual([mid.slug, low.slug, high.slug]);
    expect((await of("price-low")).map((p) => p.slug)).toEqual([low.slug, mid.slug, high.slug]);
    expect((await of("price-high")).map((p) => p.slug)).toEqual([high.slug, mid.slug, low.slug]);
    expect((await of("price-low"))[0]).toMatchObject({ fromPaise: 100_00, pricesVary: true });
    expect(Object.keys((await of("featured"))[0]!).sort()).toEqual(["availability", "descriptor", "fromPaise", "image", "isSample", "name", "pricesVary", "slug"]);
    expect((await request(app).get("/api/v1/categories").expect(200)).body.categories).toContainEqual({ slug, name: category });
  });

  test("comes twelve at a time, each product once", async () => {
    const category = unique("Row");
    const made = await Promise.all(Array.from({ length: 13 }, () => create({ category })));
    const of = (page: string) => shopPage({ category: category.toLowerCase(), sort: "price-low", page });
    const [first, second] = [await of("1"), await of("2")];
    expect([first.products.length, second.products.length, first.pages, first.total]).toEqual([12, 1, 2, 13]);
    expect(new Set([...first.products, ...second.products].map((p) => p.slug))).toEqual(new Set(made.map((p) => p.slug)));
    expect(await of("99")).toEqual(second);
  });

  test("gives saved products in the order asked for, without those gone; refuses nonsense", async () => {
    const [a, b, gone] = [await create(), await create(), await create()];
    await api.delete(`/products/${gone.id}`).expect(204);
    expect((await shopPage({ slugs: [b.slug, gone.slug, a.slug, b.slug].join(",") })).products.map((p) => p.slug)).toEqual([b.slug, a.slug]);
    for (const bad of ["sort=x", "page=0", "category=A%20B", `slugs=${Array.from({ length: 25 }, (_, i) => `a${i}`).join(",")}`, `q=${"x".repeat(81)}`, "more=1"]) await request(app).get(`/api/v1/products?${bad}`).expect(400);
  });

  test("the sitemap has real products only", async () => {
    const [real, sample] = [await create(), await create({ isSample: true })];
    const slugs = (await request(app).get("/api/v1/sitemap").expect(200)).body.products.map((p: { slug: string }) => p.slug);
    expect([slugs.includes(real.slug), slugs.includes(sample.slug)]).toEqual([true, false]);
  });
});

test("a product is hidden and shown without touching the rest of it", async () => {
  const p = await create();
  const before = (await api.get(`/products/${p.id}`).expect(200)).body.product;
  await api.put(`/products/${p.id}/live`, { isLive: false }).expect(204);
  expect(await listed(p.slug)).toEqual([]);
  await api.put(`/products/${p.id}/live`, { isLive: true }).expect(204);
  expect(await listed(p.slug)).toHaveLength(1);
  expect((await api.get(`/products/${p.id}`).expect(200)).body.product).toEqual({ ...before, updatedAt: expect.any(String) });
});
