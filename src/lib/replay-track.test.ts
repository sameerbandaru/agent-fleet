import assert from "node:assert/strict";
import test from "node:test";
import { highestRecordedUsage, recordedSessionUsage, replayTrack, OVERNIGHT_MS } from "./replay-track";
import type { FleetSession } from "./fleet-data";

const now = Date.UTC(2026, 11, 14, 12);
const s = (id: string, start: number, last: number) => ({
  id, title: id, provider: "codex", startedAt: new Date(start).toISOString(),
  lastActivityAt: new Date(last).toISOString(), endedAt: new Date(now).toISOString(),
}) as FleetSession;

test("only recorded starts and last activity appear, with no inferred milestones", () => {
  const events = replayTrack([s("a", now - OVERNIGHT_MS - 1, now - 10), s("b", now - 100, now - 100)], now);
  assert.deepEqual(events.map(({ sessionId, kind }) => [sessionId, kind]), [["b", "start-activity"], ["a", "activity"]]);
});

test("window is inclusive and invalid backwards or future observations are omitted", () => {
  const events = replayTrack([s("a", now - OVERNIGHT_MS, now + 1), s("b", now + 1, now)], now);
  assert.deepEqual(events.map(({ sessionId, kind }) => [sessionId, kind]), [["a", "start"]]);
});


test("usage uses only captured session totals and jumps to the largest session's latest observation", () => {
  const a = { ...s("a", now - 30, now - 10), tokensIn: 100, tokensOut: 50, toolCalls: 3 };
  const b = { ...s("b", now - 20, now), tokensIn: 200, tokensOut: NaN };
  const c = { ...s("c", now - OVERNIGHT_MS - 10, now - OVERNIGHT_MS - 1), tokensIn: 5000, tokensOut: 50 };
  const observations = replayTrack([a, b, c], now);
  const biggest = highestRecordedUsage(observations, new Map([[a.id, a], [b.id, b], [c.id, c]]));
  assert.equal(biggest?.event.id, "a:activity");
  assert.equal(biggest?.tokens, 150);
  assert.deepEqual(recordedSessionUsage(a), { tokens: 150, tools: 3 });
  assert.deepEqual(recordedSessionUsage(b), { tokens: null, tools: null });
});
