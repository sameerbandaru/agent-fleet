import "server-only";

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { isDemoMode } from "./env";

const hashes = {
  approved: "55ef13b997dbdd302d5ea0da849efa1000e6166c5c588565aa0303252f9e8e29",
  candidate: "3d2ed758911ba4dfce093616e5ce5106c258233b3914c8692b6ed87aa5c00f72",
} as const;

export async function readShipCheckEvidence(role: string) {
  if (!isDemoMode() || process.env.FLEET_SHIP_CHECK_REPLAY !== "1")
    return null;
  if (role !== "approved" && role !== "candidate") return null;
  try {
    const asset = await readFile(
      join(process.cwd(), "demo", "ship-check", "evidence", role + "-review.png"),
    );
    return createHash("sha256").update(asset).digest("hex") === hashes[role]
      ? asset
      : null;
  } catch {
    return null;
  }
}

export async function hasShipCheckEvidence() {
  const [approved, candidate] = await Promise.all([
    readShipCheckEvidence("approved"),
    readShipCheckEvidence("candidate"),
  ]);
  return Boolean(approved && candidate);
}
