"use client";

import { useEffect, useMemo, useState } from "react";
import type { FleetSession } from "@/lib/fleet-data";
import { collisionPairs, defaultSplit, readSplits, scopes, splitPreview, type Scope, type Split } from "@/lib/collision-radar";

type Props = { sessions: FleetSession[]; demo: boolean; now: number };
export function CollisionRadar(props: Props) {
  return <Radar key={props.demo ? "demo" : "live"} {...props} />;
}

function Radar({ sessions, demo, now }: Props) {
  const storageKey = "agent-fleet-collision-splits-v1:" + (demo ? "demo" : "live");
  const [saved, setSaved] = useState(() => new Map<string, Split>());
  const [selected, select] = useState<string | null>(null);
  const [draft, setDraft] = useState<Split>(defaultSplit);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const begin = window.setTimeout(() => {
      try { setSaved(readSplits(localStorage.getItem(storageKey))); } catch { /* session remains usable */ }
    }, 0);
    return () => { clearTimeout(begin); };
  }, [storageKey]);
  const pairs = useMemo(() => collisionPairs(sessions, now), [sessions, now]);
  const current = pairs.find((pair) => pair.id === selected) ?? (!selected && demo ? pairs[0] : undefined);
  const activeDraft = selected || !current ? draft : saved.get(current.id) ?? defaultSplit;
  const preview = splitPreview(activeDraft);
  function store() {
    if (!current || activeDraft[0] === activeDraft[1]) return;
    const next = new Map(saved);
    next.delete(current.id);
    next.set(current.id, activeDraft);
    setSaved(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify([...next].slice(-200)));
      setNotice("Split saved on this browser. Nothing was sent to the agents.");
    } catch {
      setNotice("Split kept for this visit only. Browser storage is unavailable.");
    }
  }

  return (
    <section className="box" aria-label="Collision Radar">
      <h2>Collision Radar</h2>
      <p>Find sessions that reported the same workspace path in the last 30 minutes. They may have run at different times or on different machines. This does not detect file conflicts.</p>
      {pairs.length === 0 ? <p>No recent workspace overlaps in the loaded sessions.</p> : (
        <ul>
          {pairs.map((pair) => <li key={pair.id}>
            <button type="button" className="outline" aria-pressed={current?.id === pair.id} onClick={() => {
              select(pair.id); setDraft(saved.get(pair.id) ?? defaultSplit); setNotice("");
            }}>{pair.a.title} / {pair.b.title}{saved.has(pair.id) ? " (split saved)" : ""}</button>
          </li>)}
        </ul>
      )}
      {[...saved.keys()].some((id) => !pairs.some((pair) => pair.id === id)) && (
        <details>
          <summary>Saved splits for earlier activity</summary>
          {[...saved].filter(([id]) => !pairs.some((pair) => pair.id === id)).map(([id, split]) => (
            <pre key={id}>{splitPreview(split)}</pre>
          ))}
        </details>
      )}
      {selected && !current && <p>This overlap is no longer in the active list.</p>}
      {current && <div>
        <h3>Propose a split</h3>
        <p>Choose responsibilities to share. These are your declarations, not observed work or commands.</p>
        <div className="collision-scope">{([current.a, current.b] as const).map((session, i) => (
          <label className="collision-card" key={session.id}>
            Session {i === 0 ? "A" : "B"}: {session.title}
            <select value={activeDraft[i]} onChange={(event) => {
              const scope = event.target.value as Scope;
              if (!scopes.includes(scope)) return;
              select(current.id);
              setDraft(i === 0 ? [scope, activeDraft[1]] : [activeDraft[0], scope]);
              setNotice("");
            }}>{scopes.map((scope) => <option key={scope}>{scope}</option>)}</select>
          </label>
        ))}</div>
        {activeDraft[0] === activeDraft[1] && <p>Choose different responsibilities before sharing the split.</p>}
        <h4>Copy preview</h4>
        <p>Session names, workspace paths and IDs are not included.</p>
        <textarea aria-label="Copy preview" readOnly value={preview} rows={6} />
        <div className="collision-actions">
          <button className="primary" type="button" disabled={activeDraft[0] === activeDraft[1]} onClick={store}>Save split</button>
          <button className="outline" type="button" disabled={activeDraft[0] === activeDraft[1]} onClick={async () => {
            try { await navigator.clipboard.writeText(preview); setNotice("Split copied. Share it only with the intended team."); }
            catch { setNotice("Copy unavailable. Select and copy the preview manually."); }
          }}>Copy split</button>
        </div>
      </div>}
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}
