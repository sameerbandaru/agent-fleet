import type { FleetSession } from "./fleet-data";
import { estimateCostUsd } from "./pricing";

export const labels = {
  brief: "Morning brief",
  inbox: "Review inbox",
  sessions: "Sessions",
  spend: "Token usage",
  agents: "Compare agents",
  settings: "Budget & alerts",
  board: "Saved board",
  collision: "Collision Radar",
  decisions: "Decision Cards",
  overnight: "Overnight Replay",
  reserve: "Budget Reserve",
};
export type View = keyof typeof labels;
export const tokens = (s: FleetSession) => s.tokensIn + s.tokensOut;
export const price = (s: FleetSession) =>
  estimateCostUsd(s.model, s.tokensIn, s.tokensOut);

export function routeQuestion(question: string) {
  const q = question.toLowerCase();
  if (/collision|overlap|split scope/.test(q)) return { view: "collision" as const };
  if (/decision cards?|saved decisions?|why did we choose/.test(q)) return { view: "decisions" as const };
  if (/overnight replay|replay.*(activity|overnight)|scrub/.test(q)) return { view: "overnight" as const };
  if (/budget reserve|reserve.*tokens?|plan.*budget/.test(q)) return { view: "reserve" as const };
  if (/\bhand[ -]?off\b/.test(q)) return { view: "sessions" as const };
  if (/\bbudget|\balert|\blimit|\bunder\b/.test(q)) {
    const match = q
      .replaceAll(",", "")
      .match(/(\d+(?:\.\d+)?)\s*(million|thousand|m|k)?\s*(?:tokens?\b|$)/);
    const amount =
      match && !q.includes("$")
        ? Math.round(
            Number(match[1]) *
              (match[2]?.startsWith("m") ? 1e6 : match[2] ? 1e3 : 1),
          )
        : null;
    return { view: "settings" as const, amount };
  }
  if (/compare|versus|\bvs\b/.test(q)) return { view: "agents" as const };
  if (/spend|wast|token|cost|expensive/.test(q))
    return { view: "spend" as const };
  if (/review|attention|needs me|triage/.test(q))
    return { view: "inbox" as const };
  if (/session|history|resume|timeline/.test(q))
    return { view: "sessions" as const };
  if (/brief|away|overnight/.test(q)) return { view: "brief" as const };
  return null;
}
