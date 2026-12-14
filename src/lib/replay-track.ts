import type { FleetSession } from "./fleet-data";

export const OVERNIGHT_MS = 12 * 60 * 60 * 1000;
export type ReplayObservation = {
  id: string;
  sessionId: string;
  title: string;
  provider: string;
  at: number;
  kind: "start" | "activity" | "start-activity";
};

/** The current snapshot stores only the start and latest recorded activity. */
export function replayTrack(sessions: readonly FleetSession[], now: number): ReplayObservation[] {
  const since = now - OVERNIGHT_MS;
  const result: ReplayObservation[] = [];
  for (const session of sessions) {
    const start = session.startedAt ? Date.parse(session.startedAt) : NaN;
    const activity = session.lastActivityAt ? Date.parse(session.lastActivityAt) : NaN;
    const entry = (at: number, kind: ReplayObservation["kind"]) => {
      if (!Number.isFinite(at) || at < since || at > now) return;
      result.push({
        id: [session.id, kind].join(":"), sessionId: session.id,
        title: session.title, provider: session.provider, at, kind,
      });
    };
    entry(start, activity === start ? "start-activity" : "start");
    if ((!Number.isFinite(start) || activity > start) && activity !== start) entry(activity, "activity");
  }
  return result.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
}

export function recordedSessionUsage(session: FleetSession | undefined) {
  const valid = (value: number | undefined) => typeof value === "number" && Number.isFinite(value) && value >= 0;
  const tokens = session && valid(session.tokensIn) && valid(session.tokensOut)
    ? session.tokensIn + session.tokensOut
    : null;
  return {
    tokens: tokens !== null && Number.isFinite(tokens) ? tokens : null,
    tools: session && valid(session.toolCalls) ? session.toolCalls : null,
  };
}

export function highestRecordedUsage(
  observations: readonly ReplayObservation[],
  sessions: ReadonlyMap<string, FleetSession>,
) {
  let highest: { event: ReplayObservation; tokens: number; index: number } | null = null;
  for (const [index, event] of observations.entries()) {
    const { tokens } = recordedSessionUsage(sessions.get(event.sessionId));
    if (tokens !== null && (highest === null || tokens >= highest.tokens)) {
      highest = { event, tokens, index };
    }
  }
  return highest;
}
