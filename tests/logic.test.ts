import { test } from "node:test";
import assert from "node:assert/strict";
import { computeSlots } from "../src/lib/slots.ts";
import { formatMinutes, normalizePhone, weekdayOf, addDays, nowInZone } from "../src/lib/format.ts";

test("slots fit inside opening hours", () => {
  const s = computeSlots({ open: { start: 900, end: 1020 }, busy: [], duration: 45 });
  assert.deepEqual(s.map((x) => x.start), [900, 930, 960]);
  assert.ok(s.every((x) => x.available));
});

test("slots that clash with a booking are unavailable", () => {
  const s = computeSlots({ open: { start: 900, end: 1080 }, busy: [{ start: 960, end: 990 }], duration: 30 });
  const map = Object.fromEntries(s.map((x) => [x.start, x.available]));
  assert.equal(map[930], true);
  assert.equal(map[960], false);
  assert.equal(map[990], true);
});

test("a long service cannot straddle a booking", () => {
  const s = computeSlots({ open: { start: 900, end: 1080 }, busy: [{ start: 960, end: 990 }], duration: 60 });
  const map = Object.fromEntries(s.map((x) => [x.start, x.available]));
  assert.equal(map[900], true); // 900–960 touches but does not overlap
  assert.equal(map[930], false);
  assert.equal(map[990], true);
});

test("past times are unavailable, closed days are empty", () => {
  const s = computeSlots({ open: { start: 900, end: 1020 }, busy: [], duration: 30, notBefore: 950 });
  assert.deepEqual(s.filter((x) => x.available).map((x) => x.start), [960, 990]);
  assert.deepEqual(computeSlots({ open: null, busy: [], duration: 30 }), []);
});

test("formatting and phones", () => {
  assert.equal(formatMinutes(17 * 60 + 30), "٥:٣٠ م");
  assert.equal(formatMinutes(9 * 60), "٩:٠٠ ص");
  assert.equal(formatMinutes(12 * 60), "١٢:٠٠ م");
  assert.equal(normalizePhone("0551234567"), "966551234567");
  assert.equal(normalizePhone("٠٥٥١٢٣٤٥٦٧"), "966551234567");
  assert.equal(normalizePhone("+966 55 123 4567"), "966551234567");
  assert.equal(normalizePhone("123"), null);
});

test("dates", () => {
  assert.equal(weekdayOf("2026-12-10"), 4); // Thursday
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  const r = nowInZone("Asia/Riyadh", new Date("2026-12-10T21:30:00Z"));
  assert.deepEqual(r, { date: "2026-12-11", minute: 30 });
});

import { startOfWeek, isValidISODate } from "../src/lib/format.ts";

test("weeks start on Saturday", () => {
  assert.equal(startOfWeek("2026-12-10"), "2026-12-05"); // Thursday → Saturday before
  assert.equal(startOfWeek("2026-12-12"), "2026-12-12"); // Saturday itself
  assert.equal(startOfWeek("2026-12-11"), "2026-12-05"); // Friday ends the week
  assert.equal(isValidISODate("2026-02-30"), false);
  assert.equal(isValidISODate("2026-02-28"), true);
});
