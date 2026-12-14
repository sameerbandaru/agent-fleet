import type { FleetSession } from "./fleet-data";

const ACTIVE_WINDOW_MS = 30 * 60_000;
export const scopes = ["Implementation", "Tests", "Documentation", "Review only"] as const;
export type Scope = (typeof scopes)[number];
export type Split = [Scope, Scope];
export const defaultSplit: Split = ["Implementation", "Tests"];

function workspaceKey(cwd: string | null) {
  if (!cwd?.trim()) return null;
  const path = cwd.trim().replace(/\\/g, "/").replace(/\/+$/, "");
  return /^[A-Z]:\//i.test(path) ? path.toLowerCase() : path;
}

export function collisionPairs(sessions: FleetSession[], now: number) {
  const groups = new Map<string, FleetSession[]>();
  for (const session of sessions) {
    const key = workspaceKey(session.cwd);
    const activity = Date.parse(session.lastActivityAt ?? "");
    const recent =
      Number.isFinite(activity) && activity <= now && now - activity <= ACTIVE_WINDOW_MS;
    if (!key || !recent) continue;
    const group = groups.get(key) ?? [];
    group.push(session);
    groups.set(key, group);
  }
  return [...groups.values()].flatMap((group) =>
    group.sort((a, b) => a.id.localeCompare(b.id)).flatMap((a, index) =>
      group.slice(index + 1).filter((b) => a.id !== b.id).map((b) => ({
        id: JSON.stringify([a.id, b.id]),
        a, b,
      })),
    ),
  );
}

export function readSplits(raw: string | null): Map<string, Split> {
  try {
    const entries: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(entries)) return new Map();
    return new Map(entries.filter((entry): entry is [string, Split] =>
      Array.isArray(entry) && entry.length === 2 && typeof entry[0] === "string" &&
      Array.isArray(entry[1]) && entry[1].length === 2 &&
      entry[1].every((choice: Scope) => scopes.includes(choice)),
    ).slice(-200));
  } catch {
    return new Map();
  }
}

export function splitPreview([a, b]: Split) {
  return [
    "Proposed work split",
    "Session A: " + a,
    "Session B: " + b,
    "Treat these as agreed responsibilities only after both operators confirm.",
    "Check existing changes before editing. If the work overlaps, pause and agree on a new split.",
  ].join("\n");
}
