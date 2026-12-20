export type ShipCheckStatus = "kept" | "fix-requested";
export type ShipCheckDecision = {
  pairId: string;
  status: ShipCheckStatus;
  reviewedAt: number;
};

export function shipCheckDecisionKey(pairId: string): string {
  return "agent-fleet-ship-check:v1:demo:" + pairId;
}

export function newShipCheckDecision(
  pairId: string,
  status: ShipCheckStatus,
  now = Date.now(),
): ShipCheckDecision {
  return { pairId, status, reviewedAt: now };
}

export function readShipCheckDecision(
  raw: string | null,
  pairId: string,
): ShipCheckDecision | null {
  if (!raw || raw.length > 512) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const { pairId: savedId, status, reviewedAt } = value as Partial<ShipCheckDecision>;
    if (savedId !== pairId || (status !== "kept" && status !== "fix-requested")
      || typeof reviewedAt !== "number" || !Number.isSafeInteger(reviewedAt)
      || reviewedAt < 0 || reviewedAt > 8.64e15) return null;
    return { pairId, status, reviewedAt };
  } catch {
    return null;
  }
}
