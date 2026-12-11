"use client";

import { useEffect, useState } from "react";
import {
  getSessionDetailAction,
  markReviewedAction,
  pinSessionAction,
  saveTriageNoteAction,
  snoozeSessionAction,
} from "@/app/actions/triage";
import { formatCompact, formatUsd } from "@/lib/format";

type Detail = Extract<
  Awaited<ReturnType<typeof getSessionDetailAction>>,
  { ok: true }
>["session"];

export function SessionDetailDrawer(props: {
  sessionId: string | null;
  mode: "live" | "demo";
  onClose: () => void;
  onChanged: () => void;
  onAsk: (prompt: string) => void;
}) {
  if (!props.sessionId) return null;
  return <SessionDetailDrawerInner key={props.sessionId} {...props} sessionId={props.sessionId} />;
}

function SessionDetailDrawerInner({
  sessionId,
  mode,
  onClose,
  onChanged,
  onAsk,
}: {
  sessionId: string;
  mode: "live" | "demo";
  onClose: () => void;
  onChanged: () => void;
  onAsk: (prompt: string) => void;
}) {
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState("");

  useEffect(() => {
    let cancelled = false;
    void getSessionDetailAction(sessionId)
      .then((result) => {
        if (cancelled) return;
        if (result.ok) {
          setData(result.session);
          setNote(result.session.triage?.note ?? "");
        } else {
          setError(result.error);
        }
        setLoading(false);
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : "Failed to load session");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fleet-drawer-overlay" onClick={onClose}>
      <section className="fleet-drawer" onClick={(event) => event.stopPropagation()}>
        <header className="fleet-drawer-header">
          <div>
            <div className="fleet-eyebrow">Session detail</div>
            <h2>{data?.title ?? "Loading…"}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        {loading ? <p className="fleet-rail-muted">Loading session…</p> : null}
        {error ? <p className="fleet-notice">{error}</p> : null}

        {data ? (
          <>
            <div className="fleet-drawer-grid">
              <div>
                <span>Provider</span>
                <strong>{data.provider}</strong>
              </div>
              <div>
                <span>Model</span>
                <strong>{data.model ?? "—"}</strong>
              </div>
              <div>
                <span>Status</span>
                <strong>{data.status}</strong>
              </div>
              <div>
                <span>Started</span>
                <strong>{data.startedLabel}</strong>
              </div>
              <div>
                <span>Tokens in</span>
                <strong>{formatCompact(data.tokensIn)}</strong>
              </div>
              <div>
                <span>Tokens out</span>
                <strong>{formatCompact(data.tokensOut)}</strong>
              </div>
              <div>
                <span>Cache tokens</span>
                <strong>{formatCompact(data.cacheTokens)}</strong>
              </div>
              <div>
                <span>Tool calls</span>
                <strong>{data.toolCalls}</strong>
              </div>
              <div>
                <span>Messages</span>
                <strong>{data.messageCount}</strong>
              </div>
              <div>
                <span>Est. cost</span>
                <strong>{formatUsd(data.costUsd)}</strong>
              </div>
            </div>

            <div className="fleet-drawer-section">
              <h3>Directory</h3>
              <code>{data.cwd ?? "—"}</code>
            </div>

            <div className="fleet-drawer-section">
              <h3>Timeline</h3>
              {data.timeline.map((event) => (
                <div key={`${event.label}-${event.at}`} className="fleet-drawer-event">
                  <strong>{event.label}</strong>
                  <span>{new Date(event.at).toLocaleString()}</span>
                </div>
              ))}
            </div>

            <div className="fleet-drawer-section">
              <h3>Note</h3>
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={3}
                disabled={mode === "demo"}
                placeholder={
                  mode === "demo" ? "Notes are disabled in demo mode" : "Add a handoff note…"
                }
              />
              <button
                type="button"
                disabled={mode === "demo"}
                onClick={async () => {
                  await saveTriageNoteAction(data.id, note);
                  onChanged();
                }}
              >
                Save note
              </button>
            </div>

            <div className="fleet-drawer-actions">
              <button
                type="button"
                className="primary"
                disabled={mode === "demo"}
                onClick={async () => {
                  await markReviewedAction(data.id);
                  onChanged();
                  onClose();
                }}
              >
                Mark reviewed
              </button>
              <button
                type="button"
                disabled={mode === "demo"}
                onClick={async () => {
                  await snoozeSessionAction(data.id, 60);
                  onChanged();
                  onClose();
                }}
              >
                Snooze 1h
              </button>
              <button
                type="button"
                disabled={mode === "demo"}
                onClick={async () => {
                  await pinSessionAction(data.id, !data.triage?.pinned);
                  onChanged();
                }}
              >
                {data.triage?.pinned ? "Unpin" : "Pin"}
              </button>
              <button
                type="button"
                onClick={() => {
                  onAsk(`Tell me about "${data.title}" (${data.id})`);
                  onClose();
                }}
              >
                Ask about this
              </button>
            </div>
          </>
        ) : null}
      </section>
    </div>
  );
}