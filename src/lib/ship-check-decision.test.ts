import assert from "node:assert/strict";
import { test } from "node:test";
import {
  newShipCheckDecision, readShipCheckDecision, shipCheckDecisionKey,
} from "./ship-check-decision";

test("a saved human decision round-trips only for the reviewed pair", () => {
  const pair = "sample-pair";
  const decision = newShipCheckDecision(pair, "fix-requested", 1765774500000);
  const serialized = JSON.stringify(decision);
  assert.deepEqual(readShipCheckDecision(serialized, pair), decision);
  assert.equal(readShipCheckDecision(serialized, pair + "-changed"), null);
  assert.notEqual(shipCheckDecisionKey(pair), shipCheckDecisionKey(pair + "-changed"));
  assert.deepEqual(readShipCheckDecision(JSON.stringify(
    newShipCheckDecision(pair, "kept", 1765774501000),
  ), pair)?.status, "kept");
});

test("untrusted or broken stored values cannot become a decision", () => {
  for (const data of [null, "false", "[1]", "not json", "x".repeat(513),
    '{"pairId":"a","status":"deployed","reviewedAt":1}',
    '{"pairId":"a","status":"kept","reviewedAt":-1}',
    '{"pairId":"a","status":"kept","reviewedAt":"1"}',
  ]) {
    assert.equal(readShipCheckDecision(data, "a"), null);
  }
});
