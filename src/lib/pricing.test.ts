import test from "node:test";
import assert from "node:assert/strict";
import { estimateCostUsd } from "./pricing";

test("known models are priced", () => {
  const cost = estimateCostUsd("claude-sonnet-5-5", 1_000_000, 1_000_000);
  assert.equal(cost, 18);
});

test("unknown models return null", () => {
  assert.equal(estimateCostUsd("unknown-model", 1000, 1000), null);
  assert.equal(estimateCostUsd(null, 1000, 1000), null);
});