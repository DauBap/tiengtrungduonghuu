import assert from "node:assert/strict";
import test from "node:test";
import {
  getVietnamUsageDate,
  millisecondsUntilVietnamMidnight,
} from "./ai-practice-grading-usage";

test("daily usage date follows Vietnam midnight", () => {
  assert.equal(getVietnamUsageDate(new Date("2026-12-11T16:59:59.000Z")), "2026-12-11");
  assert.equal(getVietnamUsageDate(new Date("2026-12-11T17:00:00.000Z")), "2026-12-12");
});

test("client reset timer reaches Vietnam midnight exactly", () => {
  assert.equal(
    millisecondsUntilVietnamMidnight(new Date("2026-12-11T16:59:59.500Z")),
    500,
  );
  assert.equal(
    millisecondsUntilVietnamMidnight(new Date("2026-12-11T17:00:00.000Z")),
    24 * 60 * 60 * 1000,
  );
});
