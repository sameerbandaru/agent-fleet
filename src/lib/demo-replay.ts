import type { TriageInput } from "./triage-rules";
import type { FleetSession } from "./fleet-data";

export type ReplayDay = 1 | 2;
export const REPLAY_SESSION_ID = "demo-s4";
const DAY = 86_400_000;

/** A second snapshot of the same sample fleet, not a second run or a live query. */
export function demoReplayInput<T extends TriageInput>(input: T, day: ReplayDay): T {
  const base = Date.UTC(2026, 0, 12, 9);
  const now = base + (day - 1) * DAY;
  // Round relative timestamps to a minute: source fixture creation can vary by milliseconds.
  const shift = (stamp: string | null) => {
    if (!stamp) return stamp;
    const offset = Math.round((Date.parse(stamp) - input.now) / 60_000) * 60_000;
    return Number.isFinite(offset) ? new Date(base + offset).toISOString() : stamp;
  };
  const ageLabel = (stamp: string | null) => {
    if (!stamp) return "Unknown";
    const minutes = Math.max(0, Math.floor((now - Date.parse(stamp)) / 60_000));
    return minutes < 1 ? "just now" : minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} h ago`;
  };
  return {
    ...input,
    now,
    settings: {
      ...input.settings,
      lastVisitAt: new Date(day === 1 ? base - 8 * 3_600_000 : base).toISOString(),
      previousVisitAt: null,
    },
    agents: input.agents.map(agent => {
      const lastSeenAt = shift(agent.lastSeenAt);
      return { ...agent, lastSeenAt, lastActiveLabel: ageLabel(lastSeenAt) };
    }),
    todayTokens: day === 1 ? input.todayTokens : 24_600,
    sessions: input.sessions.map((original) => {
      const session = {
        ...original,
        startedAt: shift(original.startedAt),
        startedLabel: ageLabel(shift(original.startedAt)),
        endedAt: shift(original.endedAt),
        lastActivityAt: shift(original.lastActivityAt),
      };
      return day === 2 && session.id === REPLAY_SESSION_ID
        ? {
            ...session,
            lastActivityAt: new Date(now - 60_000).toISOString(),
            endedAt: new Date(now - 60_000).toISOString(),
            tokensIn: session.tokensIn + 18_400,
            tokensOut: session.tokensOut + 6_200,
            toolCalls: session.toolCalls + 5,
          }
        : session;
    }),
  };
}

/** A local OpenUI layout populated by the selected sample snapshot. */
export function demoReplayBoard(sessions: FleetSession[], day: ReplayDay) {
  const rows = [...sessions]
    .sort((a, b) => b.tokensIn + b.tokensOut - a.tokensIn - a.tokensOut)
    .slice(0, 5)
    .map(({ id, title, provider, model, status, tokensIn, tokensOut, toolCalls }) => ({
      id, title, provider, model, status, tokensIn, tokensOut, toolCalls,
    }));
  const byProvider = new Map<string, number>();
  for (const { provider, tokensIn, tokensOut } of sessions) {
    byProvider.set(provider, (byProvider.get(provider) ?? 0) + tokensIn + tokensOut);
  }
  const totals = [...byProvider].map(([label, tokens]) => ({ label, tokens }));
  return [
    "root = Col([header, chart, details])",
    `header = Title(${JSON.stringify(`Replay day ${day} · Token review`)}, "md")`,
    `chart = TokenChart("Sample session totals by agent", ${JSON.stringify(totals)})`,
    `details = SessionTable(${JSON.stringify(rows)}, "Most-used sessions")`,
  ].join("\n");
}
