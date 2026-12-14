import assert from "node:assert/strict";
import test from "node:test";
import { matchesReviewEvidence, reviewEvidence, reviewEvidenceSchema } from "./review-evidence";

const snapshot = { title: "Run", model: null, lastActivityAt: null, tokensIn: 10, tokensOut: 4, toolCalls: 1 };

test("null and equal timestamps do not hide changed review evidence", () => {
  const reviewed = reviewEvidence(snapshot);
  assert.equal(matchesReviewEvidence(snapshot, reviewed), true);
  assert.equal(matchesReviewEvidence({ ...snapshot, tokensOut: 5 }, reviewed), false);
  assert.equal(matchesReviewEvidence({ ...snapshot, title: "New title" }, reviewed), false);
  assert.equal(matchesReviewEvidence({ ...snapshot, toolCalls: 2 }, reviewed), false);
  assert.equal(matchesReviewEvidence({ ...snapshot, model: "new" }, reviewed), false);
});

test("Supabase timestamps keep offsets and fractional precision", () => {
  const lastActivityAt = "2026-12-12T09:00:00.123456+00:00";
  assert.equal(reviewEvidenceSchema.parse({ ...snapshot, lastActivityAt }).lastActivityAt, lastActivityAt);
});
