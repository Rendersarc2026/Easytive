import assert from "node:assert/strict";
import { test } from "node:test";
import { formatPaise, readFilters, shopAddress } from "./catalogue.ts";

test("prices read the Indian way, with paise only when there are any", () => {
  assert.equal(formatPaise(119900), "Rs. 1,199");
  assert.equal(formatPaise(12345650), "Rs. 1,23,456.50");
});

test("a hand-typed address falls back to safe filters", () => {
  assert.deepEqual(readFilters({ category: ["a", "b"], q: "x".repeat(500), sort: "drop table", page: "-1" }), { category: "", q: "x".repeat(80), sort: "featured", page: 1 });
  assert.deepEqual(readFilters({ category: "night", q: "  tea ", sort: "price-low", page: "3" }), { category: "night", q: "tea", sort: "price-low", page: 3 });
  assert.equal(readFilters({ category: "Not A Slug" }).category, "");
});

test("the address keeps only what was changed, and reads back the same", () => {
  assert.equal(shopAddress({ category: "", q: "", sort: "featured", page: 1 }), "/shop");
  const filters = { category: "night", q: "a & b", sort: "price-high", page: 2 } as const;
  const address = shopAddress(filters);
  assert.equal(address, "/shop?category=night&q=a+%26+b&sort=price-high&page=2");
  assert.deepEqual(readFilters(Object.fromEntries(new URLSearchParams(address.split("?")[1]))), filters);
});
