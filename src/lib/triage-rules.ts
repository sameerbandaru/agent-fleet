import type { FleetAgent, FleetSession, FleetSettings, TriageState } from "./fleet-data";
import { matchesReviewEvidence } from "./review-evidence";

export function isSessionReviewed(session: FleetSession, state?: TriageState): boolean {
  if (!state?.reviewedAt) return false;
  if (state.reviewedEvidence) return matchesReviewEvidence(session, state.reviewedEvidence);
  // Older reviews did not capture evidence. Preserve their existing activity-based behavior.
  return !session.lastActivityAt || Date.parse(state.reviewedAt) >= Date.parse(session.lastActivityAt);
}

export type Severity = "critical" | "high" | "medium" | "low" | "info";

export interface TriageReason {
  kind: string;
  severity: Severity;
  title: string;
  detail: string;
  evidence: string[];
}

export interface TriageItem {
  id: string;
  entityType: "session" | "agent" | "fleet";
  title: string;
  provider?: string;
  model?: string | null;
  status?: string;
  tokens?: number;
  costUsd?: number | null;
  lastActivityAt?: string | null;
  cwd?: string | null;
  sessionId?: string;
  agentId?: string;
  severity: Severity;
  score: number;
  reasons: TriageReason[];
}

export interface TriageResult {
  headline: string;
  counts: Record<Severity, number>;
  items: TriageItem[];
  pinned: TriageItem[];
}

export interface TriageInput {
  now: number;
  sessions: FleetSession[];
  agents: FleetAgent[];
  todayTokens: number;
  previousDaysMedian: number;
  medianSessionTokens: number;
  states: Record<string, TriageState>;
  settings: Pick<FleetSettings, "dailyTokenBudget" | "sessionTokenThreshold" | "quietMinutes">;
  includeReviewed?: boolean;
}

const WEIGHT: Record<Severity, number> = {
  info: 0,
  low: 10,
  medium: 40,
  high: 70,
  critical: 100,
};

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function ageMs(iso: string | null | undefined, now: number): number {
  if (!iso) return Number.POSITIVE_INFINITY;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? now - t : Number.POSITIVE_INFINITY;
}

function highest(reasons: TriageReason[]): Severity {
  return reasons.reduce<Severity>(
    (best, r) => (WEIGHT[r.severity] > WEIGHT[best] ? r.severity : best),
    "info",
  );
}

function scoreFor(
  reasons: TriageReason[],
  tokens: number,
  lastActivityAt: string | null | undefined,
  now: number,
): number {
  const severity = Math.max(...reasons.map((r) => WEIGHT[r.severity]));
  const recency = Math.max(0, 1 - ageMs(lastActivityAt, now) / 86_400_000) * 20;
  const impact = Math.min(20, Math.log10(tokens + 1) * 3);
  return Math.round(severity + recency + impact);
}

function meaningful(s: FleetSession): boolean {
  return s.tokensIn + s.tokensOut >= 50_000 || s.toolCalls >= 5;
}

export function buildTriage(input: TriageInput): TriageResult {
  const items: TriageItem[] = [];
  const pinned: TriageItem[] = [];

  if (input.settings.dailyTokenBudget) {
    const budget = input.settings.dailyTokenBudget;
    if (input.todayTokens >= budget) {
      const reason: TriageReason = {
        kind: "budget_exceeded",
        severity: "critical",
        title: "Daily token budget exceeded",
        detail: `${Math.round((input.todayTokens / budget) * 100)}% of the ${budget.toLocaleString()} token budget is used.`,
        evidence: [`${input.todayTokens.toLocaleString()} tokens today`],
      };
      items.push({
        id: "fleet-budget",
        entityType: "fleet",
        title: "Daily token budget exceeded",
        severity: "critical",
        score: scoreFor([reason], input.todayTokens, null, input.now),
        reasons: [reason],
      });
    } else if (input.todayTokens >= budget * 0.8) {
      const reason: TriageReason = {
        kind: "budget_warning",
        severity: "high",
        title: "Approaching the daily token budget",
        detail: `${Math.round((input.todayTokens / budget) * 100)}% of today's budget is used.`,
        evidence: [`${input.todayTokens.toLocaleString()} tokens today`],
      };
      items.push({
        id: "fleet-budget",
        entityType: "fleet",
        title: "Approaching the daily token budget",
        severity: "high",
        score: scoreFor([reason], input.todayTokens, null, input.now),
        reasons: [reason],
      });
    }
  }

  if (
    input.previousDaysMedian > 0 &&
    input.todayTokens >= input.previousDaysMedian * 2 &&
    input.todayTokens > 250_000
  ) {
    const reason: TriageReason = {
      kind: "spend_spike",
      severity: "high",
      title: "Token spend is running hot",
      detail: `Today is ${(input.todayTokens / input.previousDaysMedian).toFixed(1)}x your 7-day median.`,
      evidence: [
        `${input.todayTokens.toLocaleString()} tokens today`,
        `${Math.round(input.previousDaysMedian).toLocaleString()} median daily tokens`,
      ],
    };
    items.push({
      id: "fleet-spend-spike",
      entityType: "fleet",
      title: "Token spend is running hot",
      severity: "high",
      score: scoreFor([reason], input.todayTokens, null, input.now),
      reasons: [reason],
    });
  }

  for (const s of input.sessions) {
    const tokens = s.tokensIn + s.tokensOut;
    const state = input.states[s.id];
    const snoozed = state?.snoozedUntil && Date.parse(state.snoozedUntil) > input.now;
    if (snoozed) continue;

    const reviewed = isSessionReviewed(s, state);
    const reasons: TriageReason[] = [];

    if (
      meaningful(s) &&
      ageMs(s.lastActivityAt, input.now) <= 24 * 3600_000 &&
      (!reviewed || input.includeReviewed)
    ) {
      reasons.push({
        kind: reviewed ? "reviewed" : "unreviewed",
        severity: reviewed ? "info" : "medium",
        title: reviewed ? "Reviewed work" : "Unreviewed work",
        detail: `${s.title} has ${tokens.toLocaleString()} tokens and ${s.toolCalls} tool calls.`,
        evidence: [s.provider, s.model ?? "unknown model", s.cwd ?? "unknown directory"],
      });
    }

    const outlierFloor = Math.max(
      input.settings.sessionTokenThreshold,
      input.medianSessionTokens * 3,
    );
    if (
      tokens > 0 &&
      tokens >= outlierFloor &&
      ageMs(s.lastActivityAt, input.now) <= 24 * 3600_000
    ) {
      reasons.push({
        kind: "token_outlier",
        severity: "high",
        title: "Unusually high token use",
        detail: `${tokens.toLocaleString()} tokens, above the ${Math.round(outlierFloor).toLocaleString()} token outlier floor.`,
        evidence: [
          `${s.tokensIn.toLocaleString()} in`,
          `${s.tokensOut.toLocaleString()} out`,
          `${s.toolCalls} tool calls`,
        ],
      });
    }

    const quietMs = ageMs(s.lastActivityAt, input.now);
    if (
      s.status === "idle" &&
      quietMs >= input.settings.quietMinutes * 60_000 &&
      tokens >= 100_000
    ) {
      reasons.push({
        kind: "quiet",
        severity: "medium",
        title: "Session went quiet",
        detail: `No activity for ${Math.floor(quietMs / 60_000)} min after ${tokens.toLocaleString()} tokens.`,
        evidence: [s.title, s.model ?? "unknown model"],
      });
    }

    const isPinned = Boolean(state?.pinned);
    if (reasons.length === 0 && !isPinned) continue;
    if (reasons.length === 0 && isPinned) {
      reasons.push({
        kind: "pinned",
        severity: "info",
        title: "Pinned session",
        detail: "Kept here for quick access.",
        evidence: [s.provider, s.model ?? "unknown model"],
      });
    }
    const item: TriageItem = {
      id: `session-${s.id}`,
      entityType: "session",
      title: s.title,
      provider: s.provider,
      model: s.model,
      status: s.status,
      tokens,
      costUsd: null,
      lastActivityAt: s.lastActivityAt,
      cwd: s.cwd,
      sessionId: s.id,
      severity: highest(reasons),
      score: scoreFor(reasons, tokens, s.lastActivityAt, input.now),
      reasons,
    };
    if (isPinned) pinned.push(item);
    else if (!reviewed || input.includeReviewed) items.push(item);
  }

  for (const a of input.agents) {
    const age = ageMs(a.lastSeenAt, input.now);
    if (a.status !== "offline" || age < 6 * 3600_000 || age > 48 * 3600_000) continue;
    const reason: TriageReason = {
      kind: "agent_offline",
      severity: age > 24 * 3600_000 ? "high" : "medium",
      title: `No ${a.name} sync for ${Math.floor(age / 3600_000)} h`,
      detail: `The ${a.name} collector last synced ${a.lastActiveLabel}.`,
      evidence: [a.machineName ?? "unknown machine", a.model ?? "unknown model"],
    };
    items.push({
      id: `agent-${a.id}`,
      entityType: "agent",
      title: reason.title,
      provider: a.provider,
      model: a.model,
      status: a.status,
      agentId: a.id,
      severity: reason.severity,
      score: scoreFor([reason], a.tokens, a.lastSeenAt, input.now),
      reasons: [reason],
    });
  }

  items.sort((a, b) => b.score - a.score);
  pinned.sort((a, b) => b.score - a.score);

  const counts: Record<Severity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
  };
  for (const item of items) counts[item.severity]++;
  const attention = counts.critical + counts.high + counts.medium;
  const headline =
    attention === 0
      ? "You're all caught up"
      : attention === 1
        ? "1 thing needs you"
        : `${attention} things need you`;

  return { headline, counts, items, pinned };
}
