import { buildTriage } from "./triage-rules";
import { reviewEvidence } from "./review-evidence";
import test from "node:test";
import assert from "node:assert/strict";
import { demoFleetData } from "./demo-fleet";
import { demoReplayInput, demoReplayBoard, REPLAY_SESSION_ID } from "./demo-replay";

function freshInput() {
  const { sessions, agents, generatedAt } = demoFleetData();
  return {
    sessions, agents,
    now: Date.parse(generatedAt),
    todayTokens: 500_000,
    previousDaysMedian: 300_000,
    medianSessionTokens: 55_000,
    states: {},
    settings: { dailyTokenBudget: 900_000, sessionTokenThreshold: 200_000, quietMinutes: 15, lastVisitAt: new Date(Date.parse(generatedAt) - 8 * 3_600_000).toISOString(), previousVisitAt: null },
  };
}

test("the second day updates only one session without resetting its identity", () => {
  const input = freshInput();
  const first = demoReplayInput(input, 1);
  const second = demoReplayInput(input, 2);
  assert.equal(second.now - first.now, 86_400_000);
  assert.equal(second.todayTokens, 24_600);
  assert.deepEqual(second.sessions.map(s => s.id), first.sessions.map(s => s.id));
  const changed = second.sessions.filter((s, i) => s.lastActivityAt !== first.sessions[i].lastActivityAt);
  assert.deepEqual(changed.map(s => s.id), [REPLAY_SESSION_ID]);
  assert.ok(Date.parse(changed[0].lastActivityAt!) > first.now);
  assert.equal(input.todayTokens, 500_000);
});

test("replay visit anchors make the activity headline match each day", () => {
  const input = freshInput();
  const first = demoReplayInput(input, 1);
  const second = demoReplayInput(input, 2);
  const recent = (snapshot: typeof first) => snapshot.sessions.filter(s => !!s.lastActivityAt && s.lastActivityAt > snapshot.settings.lastVisitAt);
  assert.ok(recent(first).length > 0);
  assert.equal(Date.parse(second.settings.lastVisitAt), first.now);
  assert.deepEqual(recent(second).map(s => s.id), [REPLAY_SESSION_ID]);
});

test("a refreshed fixture retains the replay clock and session activity", () => {
  const a = demoReplayInput(freshInput(), 1);
  const b = demoReplayInput(freshInput(), 1);
  assert.equal(a.now, b.now);
  assert.deepEqual(a.sessions, b.sessions);
});

test("one OpenUI layout renders either snapshot without external tools", () => {
  const input = freshInput();
  const first = demoReplayBoard(demoReplayInput(input, 1).sessions, 1);
  const second = demoReplayBoard(demoReplayInput(input, 2).sessions, 2);
  assert.match(first, /^root = Col/);
  assert.match(second, /Replay day 2/);
  assert.match(second, /SessionTable/);
  assert.notEqual(first.split("\n")[2], second.split("\n")[2]);
});

test("only changed work reopens after both sessions were reviewed on day one", () => {
  const input = freshInput();
  const first = demoReplayInput(input, 1);
  const reviewedAt = new Date(first.now).toISOString();
  const state = (sessionId: string) => ({
    sessionId, reviewedAt, reviewedEvidence: reviewEvidence(first.sessions.find(s => s.id === sessionId)!), snoozedUntil: null, pinned: false, note: null,
  });
  const states = { [REPLAY_SESSION_ID]: state(REPLAY_SESSION_ID), "demo-s1": state("demo-s1") };
  const closed = buildTriage({ ...first, states });
  assert.ok(!closed.items.some(i => i.sessionId === REPLAY_SESSION_ID || i.sessionId === "demo-s1"));
  const next = buildTriage({ ...demoReplayInput(input, 2), states });
  assert.ok(next.items.some(i => i.sessionId === REPLAY_SESSION_ID));
  assert.ok(!next.items.some(i => i.sessionId === "demo-s1"));
});
