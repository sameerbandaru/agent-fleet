export const SHIP_CHECK_EVIDENCE = {
  // A new screenshot pair must get a new ID.
  id: "cedar-bay-55ef13b997db-3d2ed758911b",
  policy: "Show cancellation terms before checkout.",
  capturedTerms: "Cancel by 6 PM on 18 December for a full refund.",
  totalCostUsd: 0.004,
  shots: {
    approved: {
      image: "/api/ship-check/approved",
      alt: "Approved Cedar Bay checkout showing the refund terms above Confirm booking.",
      placement: "Above Confirm booking",
    },
    candidate: {
      image: "/api/ship-check/candidate",
      alt: "Candidate Cedar Bay checkout showing the same refund terms in the footer, below Confirm booking.",
      placement: "Below Confirm booking, in the footer",
    },
  },
} as const;
