import assert from "node:assert/strict";
import { test } from "node:test";
import { couponState, readCouponForm, toDay } from "./coupon-form.ts";

const read = (over: Record<string, string> = {}) => {
  const fd = new FormData();
  const base = { code: " new-year 10 ", kind: "percent", value: "10", min: "", most: "", from: "", until: "", maxUses: "", maxUsesPerEmail: "1", on: "on" };
  for (const [k, v] of Object.entries({ ...base, ...over })) fd.set(k, v);
  return readCouponForm(fd);
};

test("a filled form becomes exact values; empty means no limit", () => {
  assert.deepEqual(read(), { code: "NEWYEAR10", body: { kind: "percent", value: 10, minSubtotalPaise: 0, maxDiscountPaise: null, startsAt: null, endsAt: null, maxUses: null, maxUsesPerEmail: 1, isActive: true } });
  const fixed = read({ kind: "fixed", value: "Rs. 100.50", min: "1,000" }) as { body: { value: number; minSubtotalPaise: number } };
  assert.deepEqual([fixed.body.value, fixed.body.minSubtotalPaise], [10050, 100000]);
});

test("days are whole days in India, the last one included", () => {
  const { body } = read({ from: "2027-01-01", until: "2027-01-31" }) as { body: { startsAt: string; endsAt: string } };
  assert.deepEqual([body.startsAt, body.endsAt], ["2026-12-31T18:30:00.000Z", "2027-01-31T18:30:00.000Z"]);
  assert.deepEqual([toDay(body.startsAt), toDay(body.endsAt, true)], ["2027-01-01", "2027-01-31"]);
});

test("mistakes are named", () => {
  const wrong: Record<string, string>[] = [{ code: "A" }, { value: "" }, { value: "10.5" }, { value: "101" }, { value: "0" }, { kind: "fixed", value: "0" }, { kind: "fixed", value: "50", most: "20" }, { min: "x" }, { maxUses: "0" }, { maxUses: "1.5" }, { from: "2027-02-01", until: "2027-01-31" }, { from: "2027-13-40" }];
  for (const over of wrong) assert.ok("problem" in read(over), JSON.stringify(over));
});

test("what the list says about each", () => {
  const now = Date.parse("2027-01-10T00:00:00Z");
  const c = { isActive: true, startsAt: null, endsAt: null, maxUses: null, uses: 0 };
  assert.equal(couponState(c, now), "On");
  assert.equal(couponState({ ...c, isActive: false }, now), "Off");
  assert.equal(couponState({ ...c, startsAt: "2027-01-11T00:00:00Z" }, now), "Not started");
  assert.equal(couponState({ ...c, endsAt: "2027-01-10T00:00:00Z" }, now), "Ended");
  assert.equal(couponState({ ...c, maxUses: 2, uses: 2 }, now), "Used up");
});
