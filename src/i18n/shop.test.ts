import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fill, plural } from "./fill.ts";
import { translateProblem } from "./problems.ts";
import { shop as ar, shopHome as arHome } from "./shop.ar.ts";
import { shop as en, shopHome as enHome } from "./shop.en.ts";

test("texts are filled in, and a missing value is left to see", () => {
  assert.equal(fill("{name}: {n}", { name: "Tea", n: 2 }), "Tea: 2");
  assert.equal(fill("{name}: {n}", { n: 0 }), "{name}: 0");
  // English words keep their own order inside Arabic ones.
  assert.equal(fill("أُضيف {name}", { name: "60 capsules" }), "أُضيف \u206860 capsules\u2069");
});

test("counts use the right words in both languages", () => {
  assert.deepEqual([1, 2].map((n) => plural("en", en.list.count, n)), ["1 product", "2 products"]);
  assert.deepEqual([1, 2, 5, 12, 100].map((n) => plural("ar", ar.list.count, n)), ["منتج واحد", "منتجان", "5 منتجات", "12 منتجًا", "100 منتج"]);
});

test("the API's messages are shown in Arabic, with their numbers", () => {
  assert.equal(translateProblem("You can have up to 3 of these.", ar.problems), "الحد الأقصى المتاح لك من هذا المنتج: \u20683\u2069.");
  assert.equal(translateProblem("The total is now Rs. 1,199.50. Check it, then try again.", ar.problems), "أصبح المجموع \u2068Rs. 1,199.50\u2069. راجعه ثم حاول مرة أخرى.");
  assert.equal(translateProblem("Something new", ar.problems), ar.problems!.other);
  assert.equal(translateProblem("Too small", ar.problems, true), ar.problems!.field);
  assert.equal(translateProblem("Something new", en.problems), "Something new");
});

// A message reworded in the API would fall back to "something went wrong" in Arabic.
test("every translated message is still one the store sends", () => {
  const read = (dir: string): string =>
    fs.readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((f) => /\.tsx?$/.test(f) && !f.startsWith("generated"))
      .map((f) => fs.readFileSync(path.join(dir, f), "utf8"))
      .join("\n");
  const source = [read("server/src"), fs.readFileSync("src/lib/shop-client.ts", "utf8"), fs.readFileSync("src/app/(site)/[lang]/(store)/checkout/razorpay.ts", "utf8")].join("\n").replace(/\$\{[^}]*\}/g, "{}");
  assert.deepEqual(Object.keys(ar.problems!.known).filter((english) => !source.includes(english)), []);
});

// "{price}" or "<a>" lost in a translation would drop a price or a link from the page.
test("both languages fill in the same things", () => {
  const marks = (text: string) => [...new Set(text.match(/\{\w+\}|<\w+>/g))].sort().join();
  const walk = (a: unknown, b: unknown, at: string): string[] => {
    if (typeof a === "string") return marks(a) === marks(b as string) ? [] : [at];
    if (!a || typeof a !== "object") return [];
    return Object.entries(a).flatMap(([key, value]) => (key === "problems" || key === "count" ? [] : walk(value, (b as Record<string, unknown>)[key], `${at}.${key}`)));
  };
  assert.deepEqual([...walk(en, ar, "shop"), ...walk(enHome, arHome, "shopHome")], []);
});
