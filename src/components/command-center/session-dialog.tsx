import { useRef, useEffect, useState } from "react";
import { X, Pin, Clock3, Check, Copy, ArrowRight } from "lucide-react";
import { TokenReport } from "./token-report";
import {
  buildHandoff,
  defaultScope,
  destinations,
  investigate,
  type Destination,
} from "@/lib/session-insights";
import type { FleetSession, TriageState } from "@/lib/fleet-data";
import { formatUsd } from "@/lib/format";
import { price } from "@/lib/workspace";
import type { TriageItem } from "@/lib/triage-rules";

export function SessionDialog({
  s,
  sessions,
  initialTab,
  destination,
  state,
  item,
  close,
  change,
  busy,
  error,
}: {
  s: FleetSession;
  sessions: FleetSession[];
  initialTab: SessionTab;
  destination?: Destination;
  state?: TriageState;
  item?: TriageItem;
  close: () => void;
  change: (patch: Partial<TriageState>) => void;
  busy: boolean;
  error: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [note, setNote] = useState(state?.note ?? "");
  const [tab, setTab] = useState(initialTab);
  const [scope, setScope] = useState(() => defaultScope(s, sessions));
  const [target, setTarget] = useState<Destination>(
    destination ?? (s.provider === "codex" ? "Claude Code" : "Codex"),
  );
  const [goal, setGoal] = useState(s.title);
  const [next, setNext] = useState(
    s.status === "running"
      ? "Check whether work is still in progress and coordinate before making changes."
      : s.status === "ended"
        ? "Review the latest changes and reproduce any outstanding failure before modifying code."
        : "Identify the last verified checkpoint, then continue the unfinished work.",
  );
  const [includePath, setIncludePath] = useState(false);
  const [includeTips, setIncludeTips] = useState(true);
  const [copied, setCopied] = useState("");
  const [failed, setFailed] = useState(false);
  function navigate(next: SessionTab) {
    setTab(next);
    ref.current?.scrollTo(0, 0);
  }
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const handoff = buildHandoff(s, {
    target,
    goal,
    next,
    note,
    includePath,
    advice: includeTips ? investigate(s, sessions, scope).advice : [],
  });
  return (
    <dialog
      ref={ref}
      className="session-dialog"
      aria-label="Session details"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <div className="line">
          <span>
            {s.provider} · {s.status}
          </span>
          <button aria-label="Close details" onClick={close}>
            <X />
          </button>
        </div>
        <h2>{s.title}</h2>
        <p>
          {s.model} · {s.startedLabel}
        </p>
        <div className="session-tabs">
          {(["Overview", "Token report", "Handoff"] as const).map((label) => (
            <button
              key={label}
              aria-pressed={label === tab}
              onClick={() => navigate(label)}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === "Token report" ? (
          <TokenReport
            s={s}
            sessions={sessions}
            scope={scope}
            setScope={setScope}
            onHandoff={() => navigate("Handoff")}
          />
        ) : tab === "Handoff" ? (
          <section className="handoff">
            <div className="line">
              <strong>Continue in</strong>
              <select
                aria-label="Destination agent"
                value={target}
                onChange={(e) => setTarget(e.target.value as Destination)}
              >
                {destinations.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </div>
            <label>
              Task
              <input value={goal} onChange={(e) => setGoal(e.target.value)} />
            </label>
            <label>
              Developer notes
              <textarea
                value={note}
                maxLength={2000}
                placeholder="Confirmed changes, test results, blockers…"
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            <label>
              Next step
              <textarea
                value={next}
                onChange={(e) => setNext(e.target.value)}
              />
            </label>
            {s.cwd && (
              <label className="option">
                <input
                  type="checkbox"
                  checked={includePath}
                  onChange={(e) => setIncludePath(e.target.checked)}
                />
                Include working directory
              </label>
            )}
            <label className="option">
              <input
                type="checkbox"
                checked={includeTips}
                onChange={(e) => setIncludeTips(e.target.checked)}
              />
              Include token report suggestions
            </label>
            <h2>Preview for {target}</h2>
            <pre>{handoff}</pre>
            <small>
              Check the preview for sensitive details. Copying only writes to
              your clipboard. Paste it into {target} to continue.
            </small>
            {handoff.includes("[redacted]") && (
              <p role="status">
                Possible credentials masked in the preview and copy. Original
                notes are unchanged.
              </p>
            )}
            <div className="tools">
              <button
                className="primary"
                disabled={!goal.trim() || !next.trim()}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(handoff);
                    setCopied(handoff);
                    setFailed(false);
                  } catch {
                    setCopied("");
                    setFailed(true);
                  }
                }}
              >
                <Copy />
                {copied === handoff ? "Copied" : "Copy handoff"}
              </button>
              <button className="outline" onClick={() => navigate("Overview")}>
                Back to review
              </button>
            </div>
            {failed && (
              <p role="alert">Select and copy the preview manually.</p>
            )}
          </section>
        ) : (
          <>
            <p>{s.cwd}</p>
            <div className="facts">
              {Object.entries({
                "Input tokens": s.tokensIn,
                "Output tokens": s.tokensOut,
                "Tool calls": s.toolCalls,
                "Est. cost": formatUsd(price(s)),
                Messages: s.messageCount,
                "Cache tokens": s.cacheTokens,
              }).map(([name, value]) => (
                <div key={name}>
                  {name}
                  <strong>{value.toLocaleString()}</strong>
                </div>
              ))}
            </div>
            {item?.reasons.map((r) => (
              <p key={r.kind}>
                <b>{r.title}</b> · {r.detail}
              </p>
            ))}
            <p>
              Last activity ·{" "}
              {s.lastActivityAt
                ? new Date(s.lastActivityAt).toLocaleString()
                : "Unknown"}
            </p>
            <label>
              Handoff notes
              <textarea
                value={note}
                maxLength={2000}
                onChange={(e) => {
                  setNote(e.target.value);
                  setCopied("");
                }}
                placeholder="What should the next agent know?"
              />
            </label>
            <fieldset disabled={busy}>
              <button onClick={() => change({ note })}>Save note</button>
              <button onClick={() => navigate("Handoff")}>
                Prepare handoff <ArrowRight />
              </button>
              <div className="tools">
                <button onClick={() => change({ pinned: !state?.pinned })}>
                  <Pin />
                  {state?.pinned ? "Unpin" : "Pin"}
                </button>
                <button
                  onClick={() =>
                    change({
                      snoozedUntil: new Date(
                        Date.now() + 3600000,
                      ).toISOString(),
                    })
                  }
                >
                  <Clock3 />
                  Snooze 1h
                </button>
                <button
                  className="primary"
                  onClick={() =>
                    change({ reviewedAt: new Date().toISOString() })
                  }
                >
                  <Check />
                  Mark reviewed
                </button>
              </div>
            </fieldset>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </dialog>
  );
}
export type SessionTab = "Overview" | "Token report" | "Handoff";
