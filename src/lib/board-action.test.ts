import { strict as assert } from "node:assert";
import { test } from "node:test";
import { resolveBoardAction } from "./board-action";

test("generated board actions resolve exactly one typed destination", () => {
  assert.deepEqual(resolveBoardAction({ label: "Inspect", sessionId: " s1 " }), { kind: "session", id: "s1" });
  assert.deepEqual(resolveBoardAction({ label: "See Claude sessions", provider: "claude" }), { kind: "provider", id: "claude" });
  assert.deepEqual(resolveBoardAction({ label: "Ask", prompt: "What changed?" }), { kind: "prompt", text: "What changed?" });
});

test("missing and ambiguous generated board actions do not render as buttons", () => {
  assert.equal(resolveBoardAction({ label: "No target" }), null);
  assert.equal(resolveBoardAction({ label: "Two targets", sessionId: "s1", prompt: "Ask" }), null);
  assert.equal(resolveBoardAction({ label: " ", sessionId: "s1" }), null);
});
