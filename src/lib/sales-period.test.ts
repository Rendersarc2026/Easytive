import assert from "node:assert/strict";
import { test } from "node:test";
import { presets, readPeriod } from "./sales-period.ts";

// Already 1 January in India, still 31 December in London.
const NOW = Date.parse("2026-12-31T19:00:00Z");

test("the ready choices follow the calendar in India", () => {
  assert.deepEqual(presets(NOW), [
    { label: "This month", from: "2027-01-01", to: "2027-01-01" },
    { label: "Last month", from: "2026-12-01", to: "2026-12-31" },
    { label: "Last 7 days", from: "2026-12-26", to: "2027-01-01" },
    { label: "Today", from: "2027-01-01", to: "2027-01-01" },
  ]);
});

test("a period that makes no sense shows this month and says so", () => {
  assert.deepEqual(readPeriod(undefined, undefined, NOW), { from: "2027-01-01", to: "2027-01-01", problem: null });
  assert.deepEqual(readPeriod("2026-04-01", "2027-03-31", NOW), { from: "2026-04-01", to: "2027-03-31", problem: null });
  for (const [from, to] of [["2026-02-30", "2026-03-31"], ["2026-03-02", "2026-03-01"], ["2024-01-01", "2026-01-01"], ["", ""], [["2026-01-01"], "2026-01-02"]]) assert.ok(readPeriod(from, to, NOW).problem, String(from));
});
