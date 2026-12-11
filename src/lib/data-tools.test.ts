process.env.FLEET_DEMO_MODE = "1";

import test from "node:test";
import assert from "node:assert/strict";
import { dataTools } from "./data-tools";

test("get_triage_queue executes in demo mode", async () => {
  const result = (await dataTools.get_triage_queue.execute(
    {},
    { userId: "demo-user" },
    { signal: new AbortController().signal },
  )) as { mode: string; headline: string; items: unknown[] };
  assert.equal(result.mode, "demo");
  assert.ok(result.headline.length > 0);
  assert.ok(Array.isArray(result.items));
});

test("get_spend_series executes in demo mode", async () => {
  const result = (await dataTools.get_spend_series.execute(
    { windowDays: 7, groupBy: "day" },
    { userId: "demo-user" },
    { signal: new AbortController().signal },
  )) as { mode: string; series: unknown[] };
  assert.equal(result.mode, "demo");
  assert.ok(result.series.length > 0);
});