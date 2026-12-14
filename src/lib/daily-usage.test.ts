import test from "node:test";
import assert from "node:assert/strict";
import { aggregateDailyUsage } from "./triage";

test("provider daily usage excludes other days and retains unknown cost", () => {
  const today = new Date(2026, 11, 14, 12).toISOString();
  const yesterday = new Date(2026, 11, 13, 12).toISOString();
  assert.deepEqual(aggregateDailyUsage([
    { bucketStart: today, provider: "claude-code", model: "claude-sonnet-5-5", tokensIn: 500, tokensOut: 100 },
    { bucketStart: today, provider: "claude-code", model: null, tokensIn: 200, tokensOut: 20 },
    { bucketStart: yesterday, provider: "opencode", model: null, tokensIn: 900, tokensOut: 40 },
  ], "2026-12-14"), [{ provider: "claude-code", tokens: 820, costUsd: null }]);
});
