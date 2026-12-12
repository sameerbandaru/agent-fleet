import test from "node:test";
import assert from "node:assert/strict";
import type { FleetSession, FleetSettings } from "./fleet-data";

test("FleetSession carries triage fields", () => {
  const session: FleetSession = {
    id: "s1",
    provider: "claude-code",
    providerSessionId: "p1",
    title: "Test",
    model: "claude-sonnet-5-5",
    status: "idle",
    tokensIn: 100,
    tokensOut: 50,
    toolCalls: 2,
    startedAt: new Date().toISOString(),
    lastActivityAt: new Date().toISOString(),
    startedLabel: "just now",
    cwd: "~/project",
    cacheTokens: 10,
    messageCount: 4,
    endedAt: null,
    sourcePath: null,
    agentId: "a1",
  };
  assert.equal(session.cacheTokens, 10);
});

test("FleetSettings has defaults shape", () => {
  const settings: FleetSettings = {
    dailyTokenBudget: null,
    sessionTokenThreshold: 1_000_000,
    quietMinutes: 10,
    defaultDashboardId: null,
    lastVisitAt: null,
    previousVisitAt: null,
  };
  assert.equal(settings.quietMinutes, 10);
});