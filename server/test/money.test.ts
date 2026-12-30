import { describe, expect, test } from "vitest";
import { couponDiscount, shareDiscount, totals } from "../src/modules/checkout/totals.js";
import { financialYear, invoiceNumber, splitTax } from "../src/modules/invoices/tax.js";
import { pinMatchesState } from "../src/shared/pincodes.js";

const rules = { delivery: { freeFromPaise: 99_900, chargePaise: 4_900 }, cod: { feePaise: 5_000 } };
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

describe("coupons", () => {
  const percent = (value: number, more = {}) => ({ kind: "percent" as const, value, minSubtotalPaise: 0, maxDiscountPaise: null, ...more });
  const fixed = (value: number, more = {}) => ({ kind: "fixed" as const, value, minSubtotalPaise: 0, maxDiscountPaise: null, ...more });

  test("percent is rounded down, and capped", () => {
    expect(couponDiscount(percent(10), 99_999)).toBe(9_999);
    expect(couponDiscount(percent(50, { maxDiscountPaise: 20_000 }), 100_000)).toBe(20_000);
  });

  test("never takes the goods below one rupee, the least that can be paid", () => {
    expect(couponDiscount(fixed(50_000), 30_000)).toBe(29_900);
    expect(couponDiscount(percent(100), 30_000)).toBe(29_900);
    expect(couponDiscount(fixed(50), 60)).toBe(0);
  });

  test("below its minimum order it takes off nothing", () => {
    expect(couponDiscount(fixed(1_000, { minSubtotalPaise: 50_000 }), 49_999)).toBe(0);
    expect(couponDiscount(fixed(1_000, { minSubtotalPaise: 50_000 }), 50_000)).toBe(1_000);
  });
});

describe("sharing a discount over the lines", () => {
  test("always adds up, and never takes more than a line costs", () => {
    expect(shareDiscount([10_000, 10_000, 10_000], 1_000)).toEqual([334, 333, 333]);
    for (const [amounts, discount] of [[[1, 1, 99_999], 50_000], [[33_333, 66_667], 12_345], [[100], 99], [[900_000_000, 900_000_000], 1_799_999_900]] as const) {
      const shares = shareDiscount([...amounts], discount);
      expect(sum(shares)).toBe(discount);
      shares.forEach((s, i) => expect(s).toBeLessThanOrEqual(amounts[i]!));
    }
    expect(shareDiscount([500], 0)).toEqual([0]);
  });
});

describe("order totals", () => {
  test("delivery is charged below the free amount, judged before the coupon", () => {
    expect(totals({ subtotalPaise: 50_000, discountPaise: 5_000, method: "razorpay", ...rules })).toEqual({ subtotalPaise: 50_000, discountPaise: 5_000, shippingPaise: 4_900, codFeePaise: 0, totalPaise: 49_900 });
    expect(totals({ subtotalPaise: 99_900, discountPaise: 9_990, method: "razorpay", ...rules })).toMatchObject({ shippingPaise: 0, totalPaise: 89_910 });
  });

  test("the cash-on-delivery fee is added only for cash on delivery", () => {
    expect(totals({ subtotalPaise: 100_000, discountPaise: 0, method: "cod", ...rules })).toMatchObject({ codFeePaise: 5_000, totalPaise: 105_000 });
  });
});

describe("GST inside a price", () => {
  test("in the seller's state it is two equal halves", () => {
    expect(splitTax(11_800, 18, true)).toEqual({ taxablePaise: 10_000, cgstPaise: 900, sgstPaise: 900, igstPaise: 0 });
  });
  test("elsewhere it is one amount", () => {
    expect(splitTax(11_800, 18, false)).toEqual({ taxablePaise: 10_000, cgstPaise: 0, sgstPaise: 0, igstPaise: 1_800 });
  });
  test("the parts always add up to the price", () => {
    for (const amount of [1, 99, 49_900, 119_901]) {
      for (const rate of [0, 5, 12, 18, 40]) {
        for (const same of [true, false]) {
          const t = splitTax(amount, rate, same);
          expect(t.taxablePaise + t.cgstPaise + t.sgstPaise + t.igstPaise).toBe(amount);
          expect(t.cgstPaise).toBe(t.sgstPaise);
        }
      }
    }
  });
});

describe("invoice numbers", () => {
  test("the year turns at midnight on 1 April in India", () => {
    expect(financialYear(new Date("2027-03-31T18:29:59Z"))).toBe("26-27");
    expect(financialYear(new Date("2027-03-31T18:30:00Z"))).toBe("27-28");
    expect(financialYear(new Date("2099-12-31T00:00:00Z"))).toBe("99-00");
  });
  test("stay within the 16 characters GST allows", () => {
    expect(invoiceNumber("ET", "26-27", 1)).toBe("ET/26-27/00001");
    expect(invoiceNumber("TEST", "26-27", 99_999)).toHaveLength(16);
  });
});

describe("PIN codes and states", () => {
  test.each([["682001", "32"], ["110001", "07"], ["400001", "27"], ["160017", "04"], ["403001", "30"], ["605001", "34"], ["673310", "34"], ["737101", "11"], ["744101", "35"], ["194101", "38"], ["781001", "18"], ["793001", "17"], ["500001", "36"], ["248001", "05"], ["834001", "20"]])("%s fits state %s", (pin, state) => {
    expect(pinMatchesState(pin, state)).toBe(true);
  });
  test("a clear mismatch is caught; army post offices fit any state", () => {
    expect(pinMatchesState("682001", "07")).toBe(false);
    expect(pinMatchesState("110001", "32")).toBe(false);
    expect(pinMatchesState("900001", "32")).toBe(true);
  });
});
