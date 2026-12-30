import assert from "node:assert/strict";
import { test } from "node:test";
import { readRows } from "./rows.ts";

test("only a number of rows on offer is taken from the cookie", () => {
  assert.equal(readRows("50"), 50);
  for (const bad of [undefined, "", "0", "15", "050", "1000", "all"]) assert.equal(readRows(bad), 20);
});
