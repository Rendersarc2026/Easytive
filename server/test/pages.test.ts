import { describe, expect, test } from "vitest";
import { pageQuery } from "../src/middleware/validate.js";
import { pageNumbers, pageOf } from "../src/shared/pages.js";

describe("pages", () => {
  test("a page past the end becomes the last, and an empty list has one", () => {
    expect(pageOf(41, { page: 9, size: 20 })).toEqual({ page: 3, size: 20, pages: 3, total: 41 });
    expect(pageOf(40, { page: 2, size: 20 })).toEqual({ page: 2, size: 20, pages: 2, total: 40 });
    expect(pageOf(0, { page: 5, size: 20 })).toEqual({ page: 1, size: 20, pages: 1, total: 0 });
  });
  test("holds 20 rows, or another size on offer, and refuses any other", () => {
    expect(pageQuery.parse({})).toEqual({ page: 1, size: 20 });
    expect(pageQuery.parse({ page: "2", size: "50" })).toEqual({ page: 2, size: 50 });
    for (const size of ["0", "15", "1000", "-10", "all", ""]) expect(pageQuery.safeParse({ size }).success, size).toBe(false);
    expect(pageOf(41, { page: 9, size: 10 })).toEqual({ page: 5, size: 10, pages: 5, total: 41 });
  });
  test("numbers show the ends and the neighbours", () => {
    const of = (page: number, pages: number) => pageNumbers({ page, pages }).join(" ");
    expect(of(1, 1)).toBe("1");
    expect(of(1, 3)).toBe("1 2 3");
    expect(of(4, 7)).toBe("1 2 3 4 5 6 7");
    expect(of(10, 20)).toBe("1 0 9 10 11 0 20");
    expect(of(20, 20)).toBe("1 0 19 20");
  });
});
