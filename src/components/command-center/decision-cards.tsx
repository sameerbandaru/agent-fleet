"use client";

import { useEffect, useId, useState } from "react";
import type { FleetSession } from "@/lib/fleet-data";
import {
  decisionStorageKey,
  decisionWorkspaceId,
  decisionWorkspaces,
  readDecisionCards,
  validateDecision,
  type DecisionCard,
} from "@/lib/decision-cards";

export function DecisionCards({ sessions, selectedSession, demo }: {
  sessions: FleetSession[];
  selectedSession?: FleetSession;
  demo: boolean;
}) {
  const key = decisionStorageKey(demo);
  const id = useId();
  const selectedPath = selectedSession?.cwd;
  const contextKey = JSON.stringify([key, selectedPath ?? null]);
  const [cards, setCards] = useState<DecisionCard[]>([]);
  const [workspaces, setWorkspaces] = useState<Awaited<ReturnType<typeof decisionWorkspaces>>>([]);
  const [selectedId, setSelectedId] = useState("");
  const [filter, setFilter] = useState("");
  const [loadedKey, setLoadedKey] = useState("");
  const [draft, setDraft] = useState<{ id: string; workspaceId: string; decision: string; reason: string } | null>(null);
  const [confirm, setConfirm] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function hydrate() {
      const [items, scope] = await Promise.all([
        decisionWorkspaces(sessions),
        selectedPath ? decisionWorkspaceId(selectedPath) : Promise.resolve(""),
      ]);
      if (!active) return;
      setWorkspaces(items);
      setSelectedId(scope);
      setCards(readDecisionCards(localStorage.getItem(key)));
      setLoadedKey(contextKey);
    }
    void hydrate().catch(() => {
      if (active) setError("Browser storage or workspace identification is unavailable.");
    });
    function sync(event: StorageEvent) {
      if (event.key === key || event.key === null)
        setCards(readDecisionCards(localStorage.getItem(key)));
    }
    window.addEventListener("storage", sync);
    return () => { active = false; window.removeEventListener("storage", sync); };
  }, [contextKey, key, sessions, selectedPath]);

  function save(update: (current: DecisionCard[]) => DecisionCard[]) {
    try {
      const next = update(readDecisionCards(localStorage.getItem(key)));
      localStorage.setItem(key, JSON.stringify(next));
      setCards(next);
      setError("");
      return true;
    } catch {
      setError("Could not save in this browser. Your edits are still here.");
      return false;
    }
  }

  const scope = selectedSession ? selectedId : filter;
  const visible = (loadedKey === contextKey && (!selectedSession || selectedId) ? cards : [])
    .filter(card => !scope || card.workspaceId === scope)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const workspaceName = (workspaceId: string) => {
    const name = workspaces.find(item => item.id === workspaceId)?.name;
    if (!name) return "Workspace not in this snapshot";
    return workspaces.filter(item => item.name === name).length > 1
      ? `${name} · ${workspaceId.slice(0, 6)}`
      : name;
  };
  return (
    <section className="panel" aria-labelledby={`${id}-title`} style={{ display: "grid", gap: 16, padding: 16 }}>
      <header>
        <h2 id={`${id}-title`}>{selectedSession ? "Decisions for this workspace" : "Decision cards"}</h2>
        <p>Record a choice once. Find it again when another agent works in the same workspace.</p>
        <small>Saved in this browser. Not shared with teammates or agents.</small>
      </header>
      {error && <p role="alert">{error}</p>}
      <div role="status">{status}</div>
      {loadedKey !== contextKey && !error && <p>Loading decisions…</p>}
      {loadedKey === contextKey && selectedSession && !selectedId && <p>This session has no workspace to link.</p>}
      {loadedKey === contextKey && !selectedSession && workspaces.length > 0 && (
        <label>Workspace{" "}
          <select value={filter} onChange={event => setFilter(event.target.value)}>
            <option value="">All workspaces</option>
            {workspaces.map(item => <option key={item.id} value={item.id}>{workspaceName(item.id)}</option>)}
          </select>
        </label>
      )}
      {loadedKey === contextKey && !draft && (selectedSession ? !!selectedId : workspaces.length > 0) && (
        <div className="collision-decisions"><button type="button" onClick={() => {
          setStatus(""); setError(""); setConfirm("");
          setDraft({ id: "", workspaceId: scope || workspaces[0]?.id || "", decision: "", reason: "" });
        }}>Add a decision</button></div>
      )}
      {draft && (
        <form style={{ display: "grid", gap: 12 }} onSubmit={event => {
          event.preventDefault();
          const problem = validateDecision(draft.decision, draft.reason);
          if (problem) { setError(problem); return; }
          const card = { ...draft, id: draft.id || crypto.randomUUID(),
            decision: draft.decision.trim(), reason: draft.reason.trim(), updatedAt: new Date().toISOString() };
          if (save(current => [...current.filter(item => item.id !== card.id), card])) {
            setDraft(null); setStatus("Decision saved.");
          }
        }}>
          {!selectedSession && <label>Link to workspace{" "}
            <select value={draft.workspaceId} onChange={event => setDraft({ ...draft, workspaceId: event.target.value })}>
              {!workspaces.some(item => item.id === draft.workspaceId) &&
                <option value={draft.workspaceId}>{workspaceName(draft.workspaceId)}</option>}
              {workspaces.map(item => <option key={item.id} value={item.id}>{workspaceName(item.id)}</option>)}
            </select>
          </label>}
          <label htmlFor={`${id}-decision`}>What did you decide?</label>
          <input id={`${id}-decision`} autoFocus value={draft.decision} maxLength={180} required
            onChange={event => setDraft({ ...draft, decision: event.target.value })} />
          <label htmlFor={`${id}-reason`}>Why? (optional)</label>
          <textarea id={`${id}-reason`} value={draft.reason} maxLength={600} rows={3}
            onChange={event => setDraft({ ...draft, reason: event.target.value })} />
          <small>Keep credentials and full local paths out of the card.</small>
          <div className="collision-decisions">
            <button type="submit">Save decision</button>
            <button type="button" onClick={() => { setDraft(null); setError(""); }}>Cancel</button>
          </div>
        </form>
      )}
      {loadedKey === contextKey && !visible.length && (!selectedSession || selectedId) && !draft &&
        <p>{!selectedSession && !workspaces.length ? "Decisions can be added when sessions have a workspace." : "No decisions here yet."}</p>}
      {visible.map(card => (
        <article key={card.id} style={{ paddingBlock: 12, borderTop: "1px solid var(--line, currentColor)", overflowWrap: "anywhere" }}>
          {!selectedSession && <small>{workspaceName(card.workspaceId)}</small>}
          <h3>{card.decision}</h3>
          {card.reason && <p style={{ whiteSpace: "pre-wrap" }}>{card.reason}</p>}
          {confirm === card.id ? (
            <div className="collision-decisions">
              <button type="button" onClick={() => {
                if (save(current => current.filter(item => item.id !== card.id))) {
                  if (draft?.id === card.id) setDraft(null);
                  setConfirm(""); setStatus("Decision deleted.");
                }
              }}>Delete decision</button>
              <button type="button" onClick={() => setConfirm("")}>Keep decision</button>
            </div>
          ) : (
            <div className="collision-decisions">
              <button type="button" disabled={!!draft} onClick={() => {
                setStatus(""); setError(""); setDraft(card);
              }}>Edit</button>
              <button type="button" onClick={async () => {
                const problem = validateDecision(card.decision, card.reason);
                if (problem) { setError(problem); return; }
                try {
                  await navigator.clipboard.writeText(`Decision: ${card.decision}${card.reason ? `\nReason: ${card.reason}` : ""}`);
                  setError(""); setStatus("Decision copied. Nothing was sent.");
                } catch { setError("Could not copy. You can select the decision text and copy it manually."); }
              }}>Copy decision</button>
              <button type="button" disabled={!!draft} onClick={() => { setStatus(""); setConfirm(card.id); }}>Delete</button>
            </div>
          )}
        </article>
      ))}
    </section>
  );
}
