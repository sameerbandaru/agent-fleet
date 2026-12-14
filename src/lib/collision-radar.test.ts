import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { FleetSession } from "./fleet-data";
import { collisionPairs, readSplits, splitPreview } from "./collision-radar";

const now = Date.parse("2026-12-14T12:00:00Z");
const make = (id: string, cwd: string | null, patch: Partial<FleetSession> = {}): FleetSession => ({
  id, cwd, provider: "x", providerSessionId: id, title: id, model: null,
  status: "running", tokensIn: 0, tokensOut: 0, toolCalls: 0, startedAt: null,
  lastActivityAt: "2026-12-14T11:50:00Z", startedLabel: "", cacheTokens: 0,
  messageCount: 0, endedAt: null, sourcePath: null, agentId: null, ...patch,
});

test("pairs fresh same-directory sessions and excludes weak or old matches", () => {
  const matches = collisionPairs([
    make("b", "C:/WORK/repo/", { status: "ended", endedAt: "2026-12-14T11:53:00Z" }),
    make("a", "c:/work/repo"),
    make("stale", "c:/work/repo", { lastActivityAt: "2026-12-14T11:29:00Z" }),
    make("done", "c:/work/repo", { status: "ended", endedAt: "2026-12-14T11:26:00Z", lastActivityAt: "2026-12-14T11:26:00Z" }),
    make("child", "c:/work/repo/sub"),
    make("unknown", null),
  ], now);
  assert.deepEqual(matches.map(({ a, b }) => [a.id, b.id]), [["a", "b"]]);
});

test("a saved split restores with a bounded allowlist and preview has no raw metadata", () => {
  const saved = readSplits(JSON.stringify([
    ["a", ["Implementation", "Tests"]],
    ["bad", ["private-path", "Documentation"]],
  ]));
  assert.deepEqual([...saved.keys()], ["a"]);
  assert.match(splitPreview(saved.get("a")!), /Session A: Implementation\nSession B: Tests/);
  assert.doesNotMatch(splitPreview(saved.get("a")!), /private-path/);
  assert.equal(readSplits("bad json").size, 0);
});

test("the default replay has a credible cross-provider overlap and day-two split can be restored", async () => {
  const { demoFleetData } = await import("./demo-fleet");
  const { demoReplayInput } = await import("./demo-replay");
  const fleet = demoFleetData();
  const input = {
    now: Date.parse(fleet.generatedAt), agents: fleet.agents, sessions: fleet.sessions,
    todayTokens: 1, previousDaysMedian: 1, medianSessionTokens: 1, states: {},
    settings: { dailyTokenBudget: 1, sessionTokenThreshold: 1, quietMinutes: 1 },
  };
  const first = demoReplayInput(input, 1);
  const pair = collisionPairs(first.sessions, first.now).find(({ a, b }) => a.id === "demo-s2" && b.id === "demo-s4");
  assert.ok(pair);
  assert.notEqual(pair.a.provider, pair.b.provider);
  const second = demoReplayInput(input, 2);
  assert.ok(second.sessions.some(s => s.id === pair.a.id));
  assert.ok(second.sessions.some(s => s.id === pair.b.id));
  assert.equal(collisionPairs(second.sessions, second.now).some(p => p.id === pair.id), false);
  assert.deepEqual(readSplits(JSON.stringify([[pair.id, ["Implementation", "Tests"]]])).get(pair.id), ["Implementation", "Tests"]);
});
