import test from "node:test";
import assert from "node:assert/strict";
import { demoFleetData } from "./demo-fleet";
import { buildHandoff, defaultScope, investigate } from "./session-insights";
import { routeQuestion } from "./workspace";
import { handoffRequest } from "./session-insights";

test("a named destination does not become a source filter", () => {
  assert.deepEqual(handoffRequest("Hand off Claude Code to Codex"), {
    source: "hand off claude code",
    target: "Codex",
  });
  assert.equal(handoffRequest("Prepare a handoff to Droid")?.target, "Droid");
  assert.equal(handoffRequest("Compare Claude to Codex"), null);
});

const sample = demoFleetData().sessions[0];
const s = {
  ...sample,
  id: "target",
  tokensIn: 900,
  tokensOut: 100,
  cacheTokens: 7000,
  messageCount: 10,
  toolCalls: 40,
};
const peers = [100, 200, 300].map((n, i) => ({
  ...s,
  id: "p" + i,
  tokensIn: n,
  tokensOut: 0,
  toolCalls: 5,
}));
test("compare measured peers without the target, empty rows or cache totals", () => {
  const sessions = [
    s,
    ...peers,
    { ...s, id: "zero", tokensIn: 0, tokensOut: 0 },
    { ...s, id: "unknown", model: null },
  ];
  assert.equal(defaultScope(s, sessions), "model");
  const data = investigate(s, sessions, "model");
  assert.equal(data.typical, 200);
  assert.equal(data.multiple, 5);
  assert.equal(data.inputShare, 0.9);
  assert.equal(data.share, 0.625);
  assert.equal(data.perMessage, 100);
  assert.equal(data.typicalPerMessage, 20);
  assert.ok(data.advice.some((a) => a.includes("Tool activity")));
  assert.equal(investigate(s, sessions, "provider").count, 4);
});
test("no invented baseline when there is no comparable activity", () => {
  const zero = {
    ...s,
    model: null,
    tokensIn: 0,
    tokensOut: 0,
    messageCount: 0,
  };
  const info = investigate(zero, [zero, ...peers], "model");
  for (const value of [
    info.multiple,
    info.typical,
    info.perMessage,
    info.inputShare,
    info.share,
  ])
    assert.equal(value, null);
});
test("handoff follows selected target, removes common credentials and omits paths by default", () => {
  const draft = {
    target: "Codex" as const,
    goal: "Ship export",
    next: "Check the edge case",
    note: "Verified: unit tests\nAPI_KEY=private-value\nBearer sample-token",
    includePath: false,
    advice: ["Check inputs"],
  };
  const result = buildHandoff(s, draft);
  assert.ok(!result.includes(s.cwd!));
  assert.doesNotMatch(result, /private-value|sample-token/);
  assert.match(result, /AGENTS.md/);
  assert.match(result, /Verified: unit tests/);
  assert.match(result, /Check inputs/);
  const other = buildHandoff(s, {
    ...draft,
    includePath: true,
    target: "Claude Code",
    advice: [],
  });
  assert.ok(other.includes(s.cwd!));
  assert.match(other, /CLAUDE.md/);
  assert.doesNotMatch(other, /Check inputs/);
  assert.equal(routeQuestion("Hand off a session")?.view, "sessions");
});
