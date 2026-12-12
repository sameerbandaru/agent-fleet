import type { FleetSession } from "./fleet-data";
import { median } from "./triage-rules";
import { tokens } from "./workspace";

export const scopes = {
  provider: "Same agent provider",
  model: "Same model",
  fleet: "All providers",
};
export type Scope = keyof typeof scopes;

export function investigate(
  s: FleetSession,
  sessions: FleetSession[],
  scope: Scope,
) {
  const peers = sessions.filter(
    (p) =>
      p.id !== s.id &&
      tokens(p) > 0 &&
      (scope === "fleet" ||
        (scope === "model"
          ? !!s.model && p.model === s.model
          : p.provider === s.provider)),
  );
  const total = tokens(s);
  const typical = peers.length ? median(peers.map(tokens)) : null;
  const inputShare = total ? s.tokensIn / total : null;
  const multiple = typical ? total / typical : null;
  const callMedian = peers.length
    ? median(peers.map((p) => p.toolCalls))
    : null;
  const measured = peers.filter((p) => p.messageCount > 0);
  const perMessage = s.messageCount ? total / s.messageCount : null;
  const typicalPerMessage = measured.length
    ? median(measured.map((p) => tokens(p) / p.messageCount))
    : null;
  const share = total
    ? total / (total + peers.reduce((n, p) => n + tokens(p), 0))
    : null;
  const advice = [];
  if (s.status === "running")
    advice.push(
      "Check whether the original agent is still editing before starting another run.",
    );
  if (inputShare !== null && inputShare >= 0.75)
    advice.push(
      "Input dominates. Start with a short handoff and load only the files needed for the next step.",
    );
  if (inputShare !== null && inputShare <= 0.4)
    advice.push(
      "Output dominates. Ask for a focused patch and a short verification summary.",
    );
  if (callMedian !== null && s.toolCalls >= Math.max(10, 2 * callMedian))
    advice.push(
      "Tool activity is high. Check the local history for repeated commands before rerunning tests.",
    );
  if (typicalPerMessage && perMessage && perMessage >= 2 * typicalPerMessage)
    advice.push(
      "Tokens per message are elevated. Check for large pasted logs or file contents.",
    );
  if (!advice.length)
    advice.push(
      "Check the current diff and the last test result before continuing.",
    );
  return {
    count: peers.length,
    typical,
    inputShare,
    multiple,
    share,
    callMedian,
    perMessage,
    typicalPerMessage,
    advice,
  };
}

export function defaultScope(s: FleetSession, sessions: FleetSession[]): Scope {
  for (const scope of ["model", "provider"] as const) {
    if (investigate(s, sessions, scope).count >= 3) return scope;
  }
  return "fleet";
}

export const destinations = [
  "Codex",
  "Claude Code",
  "OpenCode",
  "Droid",
] as const;
export type Destination = (typeof destinations)[number];
export function handoffRequest(question: string) {
  if (!/\bhand[ -]?off\b/i.test(question)) return null;
  const [source, destination] = question
    .toLowerCase()
    .split(/\s+(?:to|into|with)\s+/);
  const target = destinations.find((d) =>
    destination?.includes(d.toLowerCase().split(" ")[0]),
  );
  return { source, target };
}
const entry: Record<Destination, string> = {
  Codex:
    "Read the applicable AGENTS.md files and inspect the working tree before editing.",
  "Claude Code":
    "Check the applicable CLAUDE.md instructions and inspect the working tree before editing.",
  OpenCode:
    "Review the project instructions and inspect the working tree before editing.",
  Droid:
    "Check the repository guidelines and inspect the working tree before editing.",
};

// Best-effort removal for common pasted credentials. Always show the final text.
function mask(text: string) {
  return text
    .replace(
      /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
      "[redacted]",
    )
    .replace(
      /\b(?:sk-[a-zA-Z0-9_-]{12,}|gh[pousr]_[\w]{12,}|github_pat_[\w]{12,}|AKIA[A-Z0-9]{16})\b/g,
      "[redacted]",
    )
    .replace(/(\bBearer\s+)[^\s"']+/gi, "$1[redacted]")
    .replace(
      /(\b[\w-]*(?:api[_-]?key|token|password|secret|authorization)["']?\s*[:=]\s*).*/gi,
      "$1[redacted]",
    )
    .replace(/(https?:\/\/)[^/\s]+:[^/\s]+@/gi, "$1[redacted]@");
}

export function buildHandoff(
  s: FleetSession,
  draft: {
    target: Destination;
    goal: string;
    note: string;
    next: string;
    includePath: boolean;
    advice: string[];
  },
) {
  return mask(
    [
      "Continue this task in " + draft.target,
      entry[draft.target],
      "",
      "Task: " + draft.goal.trim(),
      "Previous session: " +
        s.provider +
        " · " +
        s.status +
        (s.model ? " · " + s.model : ""),
      draft.includePath && s.cwd ? "Working directory: " + s.cwd : null,
      s.lastActivityAt ? "Last activity: " + s.lastActivityAt : null,
      "Recorded usage: " +
        tokens(s) +
        " input + output tokens, " +
        s.toolCalls +
        " tool calls.",
      draft.note.trim() ? "Developer notes: " + draft.note.trim() : null,
      "",
      "Suggested next step: " + draft.next.trim(),
      ...draft.advice.map((a) => "- " + a),
      "Verify previous changes and report what passed, what failed and what remains. Session status alone does not confirm completion.",
    ]
      .filter((line) => line !== null)
      .join("\n"),
  );
}
