import assert from "node:assert/strict";
import { test } from "node:test";
import { faqsToText, ingredientsToText, parseFaqs, parseIngredients, readProductForm, readStockForm, toPaise, toRupees } from "./product-form.ts";

test("rupees become paise exactly", () => {
  for (const [typed, paise] of [["1,199", 119900], ["1199.5", 119950], [" 0.07 ", 7], ["19.99", 1999], ["Rs. 899", 89900]] as const) assert.equal(toPaise(typed), paise, typed);
  for (const bad of ["", "abc", "1.999", "-5", "1e3"]) assert.equal(toPaise(bad), null, bad);
  assert.equal(toRupees(119900), "1199");
  assert.equal(toRupees(119950), "1199.50");
});

test("ingredients: one a line, the dose after a bar", () => {
  const list = [{ name: "Cranberry", dose: "36 mg" }, { name: "Melatonin", dose: "" }];
  assert.deepEqual(parseIngredients("Cranberry | 36 mg\n\n Melatonin \n"), list);
  assert.deepEqual(parseIngredients(ingredientsToText(list)), list);
});

test("questions: first line asks, the rest answers, blank line between", () => {
  const list = [{ question: "Is it vegetarian?", answer: "Yes.\nThe capsule too." }, { question: "How many?", answer: "Two." }];
  assert.deepEqual(parseFaqs("Is it vegetarian?\nYes.\nThe capsule too.\n\n\nHow many?\nTwo.\n"), list);
  assert.deepEqual(parseFaqs(faqsToText(list)), list);
  assert.equal(parseFaqs("A question with no answer"), null);
});

function form(over: Record<string, string> = {}, packs = [{ id: "", sku: "ut-60", name: "60 capsules", price: "999", mrp: "1,199", lowStockAt: "5", weightGrams: "" }]) {
  const fd = new FormData();
  const base = { name: "UTI", descriptor: "", description: "", category: "Urinary", ingredients: "Cranberry", directions: "", warnings: "", faqs: "", hsnCode: "", gstPercent: "", fssaiLicence: "", manufacturer: "", countryOfOrigin: "India", shelfLife: "", position: "", isLive: "on" };
  for (const [k, v] of Object.entries({ ...base, ...over })) fd.set(k, v);
  for (const p of packs) for (const [k, v] of Object.entries(p)) fd.append(`variant.${k}`, v);
  return fd;
}

test("a filled-in form becomes what the API expects", () => {
  const result = readProductForm(form());
  assert.ok("body" in result);
  assert.deepEqual(result.body.variants, [{ sku: "UT-60", name: "60 capsules", pricePaise: 99900, mrpPaise: 119900, lowStockAt: 5, weightGrams: null }]);
  assert.deepEqual([result.body.isLive, result.body.isSample, result.body.gstPercent, result.body.hsnCode, result.body.position], [true, false, null, null, 0]);
});

test("a known pack keeps its id; wholly blank pack rows are ignored", () => {
  const blank = { id: "", sku: "", name: "", price: "", mrp: "", lowStockAt: "", weightGrams: "" };
  const result = readProductForm(form({}, [{ id: "0197f000-0000-7000-8000-000000000000", sku: "A", name: "60", price: "1", mrp: "1", lowStockAt: "", weightGrams: "90" }, blank]));
  assert.ok("body" in result);
  assert.deepEqual(result.body.variants, [{ id: "0197f000-0000-7000-8000-000000000000", sku: "A", name: "60", pricePaise: 100, mrpPaise: 100, lowStockAt: 10, weightGrams: 90 }]);
});

test("problems are named, not guessed around", () => {
  const problem = (fd: FormData) => { const r = readProductForm(fd); return "problem" in r ? r.problem : null; };
  assert.match(problem(form({ name: "" }))!, /name/i);
  assert.match(problem(form({}, []))!, /pack/i);
  assert.match(problem(form({}, [{ id: "", sku: "A", name: "60", price: "12x", mrp: "1", lowStockAt: "", weightGrams: "" }]))!, /price/i);
  assert.match(problem(form({}, [{ id: "", sku: "A", name: "60", price: "200", mrp: "100", lowStockAt: "", weightGrams: "" }]))!, /MRP/);
  assert.match(problem(form({ gstPercent: "abc" }))!, /GST/);
  assert.match(problem(form({ faqs: "Only a question" }))!, /question/i);
});

test("a stock change's reason decides whether it adds or removes", () => {
  const change = (reason: string, count: string, note = "") => {
    const fd = new FormData();
    fd.set("reason", reason);
    fd.set("count", count);
    fd.set("note", note);
    return readStockForm(fd);
  };
  assert.deepEqual(change("received", " 25 ", " Batch 7 "), { delta: 25, reason: "received", note: "Batch 7" });
  assert.deepEqual(change("returned", "1"), { delta: 1, reason: "returned", note: "" });
  assert.deepEqual(change("damaged", "3"), { delta: -3, reason: "damaged", note: "" });
  assert.deepEqual(change("correction-up", "2"), { delta: 2, reason: "correction", note: "" });
  assert.deepEqual(change("correction-down", "2"), { delta: -2, reason: "correction", note: "" });
  for (const bad of ["", "0", "-4", "2.5", "abc", "1234567"]) assert.equal(change("received", bad), null);
  assert.equal(change("constructor", "2"), null);
});
