import test from "node:test";
import assert from "node:assert/strict";
import { formatCompact, formatUsd } from "./format";

test("formatCompact scales thousands and millions", () => {
  assert.equal(formatCompact(999), "999");
  assert.equal(formatCompact(1_500), "1.5k");
  assert.equal(formatCompact(2_500_000), "2.5M");
  assert.equal(formatCompact(null), "—");
});

test("formatUsd formats estimates", () => {
  assert.equal(formatUsd(0), "$0.00");
  assert.equal(formatUsd(12.5), "$12.50");
  assert.equal(formatUsd(null), "—");
});