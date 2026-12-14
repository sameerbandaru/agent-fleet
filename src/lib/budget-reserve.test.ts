import assert from "node:assert/strict";
import test from "node:test";
import { parseTokenCount, planBudget } from "./budget-reserve";

test("shows exact headroom, exact fit and overshoot", () => {
  assert.deepEqual(planBudget(550_000, 1_000_000, 250_000, 100_000), {
    projected: 800_000, reserve: 100_000, total: 900_000, headroom: 100_000,
  });
  assert.equal(planBudget(550_000, 1_000_000, 350_000, 100_000)?.headroom, 0);
  assert.equal(planBudget(550_000, 1_000_000, 350_001, 100_000)?.headroom, -1);
});

test("unknown readings, invalid plans and overflow have no projection", () => {
  assert.equal(planBudget(null, 1_000_000, 1, 1), null);
  assert.equal(planBudget(0, null, 1, 1), null);
  assert.equal(planBudget(1, 10, null, 1), null);
  assert.equal(planBudget(1, 10, -1, 1), null);
  assert.equal(planBudget(1, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, 1), null);
  assert.equal(planBudget(0, 1, 0, 0)?.headroom, 1);
});

test("token entry accepts whole numbers only", () => {
  assert.equal(parseTokenCount(" 0 "), 0);
  assert.equal(parseTokenCount("0010"), 10);
  for (const invalid of ["", "-1", "1.5", "1e2", "Infinity", "9007199254740992"]) {
    assert.equal(parseTokenCount(invalid), null);
  }
});
