import test from "node:test";
import assert from "node:assert/strict";
import type { FleetAgent, FleetSession } from "./fleet-data";
import { buildTriage, median, type TriageInput } from "./triage-rules";

const now = Date.parse("2026-12-12T12:00:00Z");
const iso = (minsAgo: number) => new Date(now - minsAgo * 60_000).toISOString();

function session(overrides: Partial<FleetSession> = {}): FleetSession {
  return {
    id: "s1",
    provider: "claude-code",
    providerSessionId: "p1",
    title: "Test session",
    model: "claude-sonnet-5-5",
    status: "ended",
    tokensIn: 1_000,
    tokensOut: 500,
    toolCalls: 1,
    startedAt: iso(120),
    lastActivityAt: iso(60),
    startedLabel: "2 h ago",
    cwd: "~/project",
    cacheTokens: 0,
    messageCount: 2,
    endedAt: iso(60),
    sourcePath: null,
    agentId: "a1",
    ...overrides,
  };
}

function agent(overrides: Partial<FleetAgent> = {}): FleetAgent {
  return {
    id: "a1",
    provider: "claude-code",
    name: "Claude Code",
    machineName: "workstation",
    status: "idle",
    model: "claude-sonnet-5-5",
    sessions24h: 1,
    tokens: 1_500,
    lastSeenAt: iso(30),
    lastActiveLabel: "30 min ago",
    ...overrides,
  };
}

function input(overrides: Partial<TriageInput> = {}): TriageInput {
  return {
    now,
    sessions: [],
    agents: [],
    todayTokens: 0,
    previousDaysMedian: 0,
    medianSessionTokens: 0,
    states: {},
    settings: {
      dailyTokenBudget: null,
      sessionTokenThreshold: 1_000_000,
      quietMinutes: 10,
    },
    ...overrides,
  };
}

test("median handles odd, even, and empty inputs", () => {
  assert.equal(median([]), 0);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([1, 2, 3, 4]), 2.5);
});

test("empty fleet is all caught up", () => {
  const result = buildTriage(input());
  assert.equal(result.headline, "You're all caught up");
  assert.deepEqual(result.items, []);
});

test("meaningful unreviewed sessions appear; tiny sessions do not", () => {
  const meaningful = session({ tokensIn: 60_000, toolCalls: 10 });
  const tiny = session({ id: "s2", tokensIn: 100, toolCalls: 1 });
  const result = buildTriage(input({ sessions: [meaningful, tiny] }));
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].sessionId, "s1");
  assert.ok(result.items[0].reasons.some((r) => r.kind === "unreviewed"));
});

test("reviewed sessions stay hidden until new activity", () => {
  const s = session({ tokensIn: 60_000, toolCalls: 10, lastActivityAt: iso(30) });
  const reviewed = buildTriage(
    input({
      sessions: [s],
      states: {
        s1: { sessionId: "s1", reviewedAt: iso(20), snoozedUntil: null, pinned: false, note: null },
      },
    }),
  );
  assert.equal(reviewed.items.length, 0);

  const reopened = buildTriage(
    input({
      sessions: [s],
      states: {
        s1: { sessionId: "s1", reviewedAt: iso(60), snoozedUntil: null, pinned: false, note: null },
      },
    }),
  );
  assert.equal(reopened.items.length, 1);
});

test("snoozed sessions stay hidden until the snooze expires", () => {
  const s = session({ tokensIn: 60_000, toolCalls: 10 });
  const hidden = buildTriage(
    input({
      sessions: [s],
      states: {
        s1: { sessionId: "s1", reviewedAt: null, snoozedUntil: iso(-60), pinned: false, note: null },
      },
    }),
  );
  assert.equal(hidden.items.length, 0);
  const visible = buildTriage(
    input({
      sessions: [s],
      states: {
        s1: { sessionId: "s1", reviewedAt: null, snoozedUntil: iso(60), pinned: false, note: null },
      },
    }),
  );
  assert.equal(visible.items.length, 1);
});

test("token outliers and unreviewed work combine into one card", () => {
  const s = session({ tokensIn: 4_000_000, tokensOut: 1_000_000, toolCalls: 10 });
  const result = buildTriage(input({ sessions: [s], medianSessionTokens: 100_000 }));
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].severity, "high");
  assert.ok(result.items[0].reasons.some((r) => r.kind === "token_outlier"));
  assert.ok(result.items[0].reasons.some((r) => r.kind === "unreviewed"));
});

test("budget and spend spikes create fleet-level items", () => {
  const budget = buildTriage(
    input({
      todayTokens: 2_000_000,
      settings: {
        dailyTokenBudget: 1_000_000,
        sessionTokenThreshold: 1_000_000,
        quietMinutes: 10,
      },
    }),
  );
  assert.equal(budget.items[0].entityType, "fleet");
  assert.equal(budget.items[0].severity, "critical");

  const spike = buildTriage(input({ todayTokens: 3_000_000, previousDaysMedian: 1_000_000 }));
  assert.ok(spike.items.some((i) => i.reasons.some((r) => r.kind === "spend_spike")));
});

test("quiet sessions are labeled as quiet, not stuck", () => {
  const s = session({ status: "idle", tokensIn: 200_000, lastActivityAt: iso(15) });
  const result = buildTriage(input({ sessions: [s] }));
  const quiet = result.items[0].reasons.find((r) => r.kind === "quiet");
  assert.ok(quiet);
  assert.match(quiet.title, /quiet/i);
  assert.doesNotMatch(quiet.title, /stuck/i);
});

test("pinned sessions are returned separately", () => {
  const s = session({ tokensIn: 60_000, toolCalls: 10, lastActivityAt: iso(30) });
  const result = buildTriage(
    input({
      sessions: [s],
      states: {
        s1: { sessionId: "s1", reviewedAt: iso(20), snoozedUntil: null, pinned: true, note: null },
      },
    }),
  );
  assert.equal(result.items.length, 0);
  assert.equal(result.pinned.length, 1);
});

test("recently offline agents are surfaced", () => {
  const a = agent({ status: "offline", lastSeenAt: iso(7 * 60) });
  const result = buildTriage(input({ agents: [a] }));
  assert.equal(result.items[0].entityType, "agent");
  assert.equal(result.items[0].agentId, "a1");
});