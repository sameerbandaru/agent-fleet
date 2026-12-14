import type { FleetSession } from "./fleet-data";

export interface DecisionCard {
  id: string;
  workspaceId: string;
  decision: string;
  reason: string;
  updatedAt: string;
}

export const decisionStorageKey = (demo: boolean) =>
  `agent-fleet-decisions-v1:${demo ? "demo" : "live"}`;

export async function decisionWorkspaceId(cwd: string): Promise<string> {
  const raw = cwd.trim();
  const normalized = /^[a-z]:[\\/]|^\\\\/i.test(raw)
    ? raw.replaceAll("\\", "/").replace(/\/+$/, "").toLowerCase()
    : raw.replace(/\/+$/, "") || "/";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalized));
  return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, "0")).join("");
}

export async function decisionWorkspaces(sessions: FleetSession[]) {
  const workspaces = new Map<string, { id: string; name: string }>();
  for (const cwd of new Set(sessions.flatMap(session => session.cwd?.trim() ? [session.cwd.trim()] : []))) {
    const name = cwd.split(/[\\/]/).filter(Boolean).at(-1) ?? "Workspace";
    const id = await decisionWorkspaceId(cwd);
    workspaces.set(id, { id, name });
  }
  return [...workspaces.values()];
}

export function validateDecision(decision: string, reason: string) {
  if (!decision.trim()) return "Write the decision first.";
  if (decision.trim().length > 180 || reason.trim().length > 600)
    return "Keep the decision under 180 characters and the reason under 600.";
  if (/(?:\b(?:sk|ghp|gho|xox[baprs])[-_][a-z0-9_-]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:token|password|api[_ -]?key)\s*[:=]\s*\S+|[a-z]:[\\/][^\s]+|(?:^|\s)(?:~\/|\/(?:Users|home|var|tmp|workspace|mnt)\/)[^\s]+)/i.test(`${decision} ${reason}`))
    return "Remove credentials and full local paths before saving.";
  return null;
}

export function readDecisionCards(raw: string | null): DecisionCard[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.filter((value): value is DecisionCard =>
      !!value && typeof value.id === "string" &&
      typeof value.workspaceId === "string" && /^[a-f0-9]{64}$/.test(value.workspaceId) &&
      typeof value.decision === "string" && typeof value.reason === "string" &&
      typeof value.updatedAt === "string" && Number.isFinite(Date.parse(value.updatedAt)) &&
      !validateDecision(value.decision, value.reason),
    ).map(({ id, workspaceId, decision, reason, updatedAt }) =>
      ({ id, workspaceId, decision, reason, updatedAt }),
    );
  } catch {
    return [];
  }
}
