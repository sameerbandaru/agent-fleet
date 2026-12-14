import test from "node:test";
import assert from "node:assert/strict";
import { decisionStorageKey, decisionWorkspaceId, readDecisionCards, validateDecision } from "./decision-cards";

test("Windows casing and separators preserve the workspace link without exposing paths", async () => {
  const original = await decisionWorkspaceId(String.raw`C:\Projects\first\portal`);
  assert.equal(original, await decisionWorkspaceId("c:/projects/first/portal/"));
  assert.notEqual(original, await decisionWorkspaceId("c:/projects/second/portal"));
  assert.match(original, /^[a-f0-9]{64}$/);
});

test("demo and live cards are not stored together", () => {
  assert.notEqual(decisionStorageKey(true), decisionStorageKey(false));
});

test("rejects recognizable secrets and full paths, retains valid decisions", () => {
  assert.equal(validateDecision("Keep delegated sign-in", "Review again next month."), null);
  assert.ok(validateDecision("Use a key", "api_key=do-not-store"));
  assert.ok(validateDecision("Keep log", "It lives in /home/user/project"));
  assert.equal(readDecisionCards("not json").length, 0);
  const values = [{ id: "1", workspaceId: "a".repeat(64), decision: "Keep the existing flow", reason: "",
    updatedAt: "2026-12-14T10:00:00Z", cwd: "must not round trip" }];
  assert.deepEqual(Object.keys(readDecisionCards(JSON.stringify(values))[0]).sort(),
    ["decision", "id", "reason", "updatedAt", "workspaceId"].sort());
});
