import { SHIP_CHECK_EVIDENCE } from "./ship-check-evidence";

export const SHIP_CHECK_FIX_REQUEST =
  "Move the cancellation terms above Confirm booking. Keep the existing cancellation wording unchanged. The candidate screenshot shows the terms in the footer. Check the new preview before shipping.";

export const SHIP_CHECK_FIX_FALLBACK =
  "Move the existing cancellation terms above Confirm booking, keep the wording unchanged, and check the new preview.";

export const SHIP_CHECK_FINDING = {
  verdict: "Needs a fix",
  detail: "The terms are present, but the candidate puts them below the Confirm booking button.",
} as const;

type Evidence = {
  id: string;
  policy: string;
  capturedTerms: string;
  totalCostUsd: number;
  shots: {
    approved: { image: string; alt: string; placement: string };
    candidate: { image: string; alt: string; placement: string };
  };
};

const quote = (value: string | number) => JSON.stringify(value);

/**
 * The Check before shipping screen is an OpenUI Lang program: base layout
 * primitives and five registered review components compose the card. The
 * renderer draws it; the leaf components own only the interactive controls.
 */
export function shipCheckProgram(evidence: Evidence = SHIP_CHECK_EVIDENCE): string {
  const { id, policy, capturedTerms, totalCostUsd, shots } = evidence;
  return [
    "root = Col([decision, finding, compare, facts, copy, review], 10)",
    `decision = Text(${quote(`Sample decision: ${policy}`)})`,
    `finding = ShipCheckFinding(${quote(SHIP_CHECK_FINDING.verdict)}, ${quote(SHIP_CHECK_FINDING.detail)})`,
    `compare = ShipCheckCompare(${quote(id)}, ${quote("Approved reference")}, ${quote("Candidate")}, ${quote(shots.approved.image)}, ${quote(shots.candidate.image)}, ${quote(shots.approved.alt)}, ${quote(shots.candidate.alt)})`,
    `facts = ShipCheckFacts(${quote(shots.approved.placement)}, ${quote(shots.candidate.placement)}, ${quote(policy)}, ${quote(capturedTerms)}, ${quote(totalCostUsd)})`,
    `copy = ShipCheckCopy(${quote(id)}, ${quote(SHIP_CHECK_FIX_REQUEST)}, ${quote(SHIP_CHECK_FIX_FALLBACK)})`,
    `review = ShipCheckReview(${quote(id)})`,
  ].join("\n");
}

export const SHIP_CHECK_PROGRAM_COMPONENTS = [
  "Col",
  "Text",
  "ShipCheckFinding",
  "ShipCheckCompare",
  "ShipCheckFacts",
  "ShipCheckCopy",
  "ShipCheckReview",
] as const;
