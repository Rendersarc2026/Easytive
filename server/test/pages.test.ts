import { describe, expect, test } from "vitest";
import { pageNumbers, pageOf } from "../src/shared/pages.js";

describe("pages", () => {
  test("a page past the end becomes the last, and an empty list has one", () => {
    expect(pageOf(41, 9)).toEqual({ page: 3, pages: 3, total: 41 });
    expect(pageOf(40, 2)).toEqual({ page: 2, pages: 2, total: 40 });
    expect(pageOf(0, 5)).toEqual({ page: 1, pages: 1, total: 0 });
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
