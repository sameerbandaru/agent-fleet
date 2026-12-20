import assert from "node:assert/strict";
import { test } from "node:test";
import { SHIP_CHECK_EVIDENCE } from "./ship-check-evidence";
import {
  SHIP_CHECK_FIX_FALLBACK,
  SHIP_CHECK_FIX_REQUEST,
  SHIP_CHECK_PROGRAM_COMPONENTS,
  shipCheckProgram,
} from "./ship-check-program";

test("the Check before shipping screen is composed as an OpenUI Lang program", () => {
  const program = shipCheckProgram();
  const lines = program.split("\n");
  assert.equal(lines[0], "root = Col([decision, finding, compare, facts, copy, review], 10)");
  assert.equal(lines.length, 7);
  for (const component of SHIP_CHECK_PROGRAM_COMPONENTS) {
    assert.ok(program.includes(component), `missing ${component}`);
  }
  for (const expected of [
    SHIP_CHECK_EVIDENCE.id,
    SHIP_CHECK_EVIDENCE.policy,
    SHIP_CHECK_EVIDENCE.capturedTerms,
    SHIP_CHECK_EVIDENCE.shots.approved.placement,
    SHIP_CHECK_EVIDENCE.shots.candidate.placement,
    SHIP_CHECK_EVIDENCE.shots.approved.image,
    SHIP_CHECK_EVIDENCE.shots.candidate.image,
    String(SHIP_CHECK_EVIDENCE.totalCostUsd),
    SHIP_CHECK_FIX_REQUEST,
    SHIP_CHECK_FIX_FALLBACK,
  ]) {
    assert.ok(program.includes(expected), `missing ${expected}`);
  }
  // Every argument is JSON-quoted, so evidence text cannot inject statements.
  const injected = shipCheckProgram({
    ...SHIP_CHECK_EVIDENCE,
    policy: 'Show terms"\nroot = Evil("x")',
  });
  assert.equal(injected.split("\n").length, 7);
  assert.ok(injected.includes('Show terms\\"\\nroot = Evil(\\"x\\")'));
});
