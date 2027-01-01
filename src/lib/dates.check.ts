// node --experimental-strip-types src/lib/dates.check.ts
import assert from "node:assert/strict";
import { dayKey, todayWIB, daysIn, monthGrid, shiftMonth, monthRange, bestDates, isDayKey } from "./dates.ts";

// grid edges: Feb 2028 is a leap year; Feb 2026 starts on a Sunday (6 blanks before the 1st)
assert.equal(daysIn(2028, 1), 29);
assert.equal(daysIn(2027, 1), 28);
const feb26 = monthGrid(2026, 1);
assert.deepEqual(feb26[0], [null, null, null, null, null, null, 1]);
assert.equal(feb26.flat().filter((d) => d !== null).length, 28);
assert.ok(feb26.every((w) => w.length === 7));
// month starting on Monday has no leading blanks (Jun 2026)
assert.equal(monthGrid(2026, 5)[0][0], 1);

// keys are built from integers, zero-padded, at a month/year boundary
assert.equal(dayKey(2026, 11, 31), "2026-12-31");
assert.equal(dayKey(2027, 0, 1), "2027-01-01");
assert.deepEqual(shiftMonth(2026, 11, 1), { y: 2027, m: 0 });
assert.deepEqual(shiftMonth(2026, 0, -1), { y: 2025, m: 11 });
assert.deepEqual(monthRange(2026, 11), { from: "2026-12-01", to: "2027-01-01" });

// todayWIB while UTC is still the previous day (UTC 18:00 = WIB 01:00 next day)
const now = new Date("2026-09-30T18:00:00Z");
assert.equal(now.toISOString().slice(0, 10), "2026-09-30");
assert.equal(todayWIB(now), "2026-10-01");

// ranking: by head-count, ties earlier first, past days excluded
const avail = new Map<string, string[]>([
  ["2026-09-29", ["a", "b", "c"]], // past -> excluded despite highest count
  ["2026-10-05", ["a"]],
  ["2026-10-03", ["a", "b"]],
  ["2026-10-02", ["a", "b"]],
  ["2026-10-09", []],
]);
assert.deepEqual(
  bestDates(avail, "2026-10-01").map((b) => b.day),
  ["2026-10-02", "2026-10-03", "2026-10-05"],
);
assert.equal(bestDates(avail, "2026-10-01", 1).length, 1);

// day-key validation
assert.ok(isDayKey("2028-02-29"));
assert.ok(!isDayKey("2027-02-29"));
assert.ok(!isDayKey("2026-13-01"));
assert.ok(!isDayKey("2026-1-1"));

console.log("dates.check: all assertions passed");
