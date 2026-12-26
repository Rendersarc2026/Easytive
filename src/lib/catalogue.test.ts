import assert from "node:assert/strict";
import { test } from "node:test";
import { categoriesOf, filterProducts, formatPaise, readFilters, type Product } from "./catalogue.ts";

const make = (slug: string, category: string, pricePaise: number, over: Partial<Product> = {}) =>
  ({
    slug, name: slug, descriptor: "", category: { slug: category, name: category }, ingredients: [], availability: "in_stock",
    variants: [{ id: slug, sku: slug, name: "60 capsules", pricePaise, mrpPaise: pricePaise, availability: "in_stock" }], ...over,
  }) as unknown as Product;
const range = [
  make("sleep", "night", 89900, { ingredients: [{ name: "Melatonin", dose: "" }] }),
  make("uti", "urinary", 109900, { descriptor: "Urinary Tract Support", ingredients: [{ name: "D-Mannose", dose: "" }] }),
  make("uric-acid", "kidney", 99900),
];
const slugs = (list: Product[]) => list.map((p) => p.slug);

test("prices read the Indian way, with paise only when there are any", () => {
  assert.equal(formatPaise(119900), "Rs. 1,199");
  assert.equal(formatPaise(12345650), "Rs. 1,23,456.50");
});

test("filters by category and keeps the shop's own order", () => {
  assert.deepEqual(slugs(filterProducts(range, { category: "night", q: "", sort: "featured" })), ["sleep"]);
  assert.deepEqual(slugs(filterProducts(range, { category: "", q: "", sort: "featured" })), ["sleep", "uti", "uric-acid"]);
});

test("searches names, descriptors and ingredients, ignoring case, dashes and word order", () => {
  const find = (q: string) => slugs(filterProducts(range, { category: "", q, sort: "featured" }));
  assert.deepEqual(find("d mannose"), ["uti"]);
  assert.deepEqual(find("SUPPORT urinary"), ["uti"]);
  assert.deepEqual(find("mela"), ["sleep"]);
  assert.deepEqual(find("zinc"), []);
});

test("sorts by price both ways without changing the original list", () => {
  assert.deepEqual(slugs(filterProducts(range, { category: "", q: "", sort: "price-low" })), ["sleep", "uric-acid", "uti"]);
  assert.deepEqual(slugs(filterProducts(range, { category: "", q: "", sort: "price-high" })), ["uti", "uric-acid", "sleep"]);
  assert.equal(range[0].slug, "sleep");
});

test("a hand-typed address falls back to safe filters", () => {
  assert.deepEqual(readFilters({ category: ["a", "b"], q: "x".repeat(500), sort: "drop table" }), { category: "", q: "x".repeat(80), sort: "featured" });
  assert.deepEqual(readFilters({ category: "night", q: "  tea ", sort: "price-low" }), { category: "night", q: "tea", sort: "price-low" });
});

test("lists each category once, in shop order", () => {
  assert.deepEqual(categoriesOf([...range, range[0]]).map((c) => c.slug), ["night", "urinary", "kidney"]);
});
