import test from "node:test";
import assert from "node:assert/strict";
import { routeQuestion } from "./workspace";

test("budget drafts accept token shorthand and ignore monetary amounts", () => {
  for (const [q, amount] of [
    ["Set a 1M token budget", 1000000],
    ["Stay under 250,000 tokens", 250000],
    ["Alert at 1.5 million tokens", 1500000],
    ["Limit spend to $10", null],
  ] as const) {
    assert.deepEqual(routeQuestion(q), { view: "settings", amount });
  }
});

test("sandbox routes common requests without guessing unrelated screens", () => {
  assert.equal(routeQuestion("Compare my agents")?.view, "agents");
  assert.equal(routeQuestion("Where did my tokens go?")?.view, "spend");
  assert.equal(routeQuestion("What needs me today?")?.view, "inbox");
  assert.equal(routeQuestion("Recent Claude Code sessions")?.view, "sessions");
  assert.equal(routeQuestion("Understand my project"), null);
});

test("new fleet tools have focused destinations", () => {
  assert.equal(routeQuestion("Find a workspace overlap")?.view, "collision");
  assert.equal(routeQuestion("Show saved decisions")?.view, "decisions");
  assert.equal(routeQuestion("Open overnight replay")?.view, "overnight");
  assert.equal(routeQuestion("Plan a token budget reserve")?.view, "reserve");
});
