process.env.FLEET_DEMO_MODE = "1";

import test from "node:test";
import assert from "node:assert/strict";
import {
  getAgentBreakdown,
  getBudgetStatus,
  getFleetOverview,
  getSessionTable,
  getSpendSeries,
  getTriageQueue,
} from "./triage";

test("demo triage queue has a headline and stats", async () => {
  const q = await getTriageQueue();
  assert.equal(q.mode, "demo");
  assert.ok(q.headline.length > 0);
  assert.ok(Array.isArray(q.items));
  assert.ok(q.stats.length >= 3);
});

test("demo overview and session table return rows", async () => {
  const overview = await getFleetOverview({ windowHours: 24 });
  assert.equal(overview.mode, "demo");
  assert.ok(overview.summary.sessions > 0);
  const table = await getSessionTable({ limit: 3 });
  assert.equal(table.rows.length, 3);
});

test("demo spend series and budget status work", async () => {
  const spend = await getSpendSeries({ windowDays: 7, groupBy: "day" });
  assert.ok(spend.series.length > 0);
  const budget = await getBudgetStatus({});
  assert.equal(budget.mode, "demo");
  assert.equal(budget.status, "unset");
  const agents = await getAgentBreakdown({ windowHours: 24 });
  assert.ok(agents.agents.length > 0);
});