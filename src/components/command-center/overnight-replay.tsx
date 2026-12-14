"use client";

import { useId, useMemo, useState } from "react";
import { highestRecordedUsage, recordedSessionUsage, replayTrack, OVERNIGHT_MS, type ReplayObservation } from "@/lib/replay-track";
import type { FleetSession } from "@/lib/fleet-data";
import styles from "./overnight-replay.module.css";

const eventLabels = {
  start: "Recorded start",
  activity: "Latest recorded activity",
  "start-activity": "Recorded start and latest activity",
} as const;
const clock = (at: number) => new Date(at).toISOString().slice(11, 16) + " UTC";
const ticks = [0, 3, 6, 9, 12];

export function OvernightReplay({
  sessions, demo, now, onInspect,
}: {
  sessions: readonly FleetSession[];
  demo: boolean;
  now: number;
  onInspect: (sessionId: string) => void;
}) {
  const id = useId();
  const events = useMemo(() => replayTrack(sessions, now), [sessions, now]);
  const sessionIndex = useMemo(() => new Map(sessions.map((session) => [session.id, session])), [sessions]);
  const highest = useMemo(() => highestRecordedUsage(events, sessionIndex), [events, sessionIndex]);
  const [cursorKey, setCursorKey] = useState<string | null>(null);
  const [baselineKey, setBaselineKey] = useState<string | null>(null);
  const start = now - OVERNIGHT_MS;
  const index = Math.max(0, events.findIndex((event) => event.id === cursorKey) + 1);
  const cursor = cursorKey === "" ? 0 : index || events.length;
  const current = cursor ? events[cursor - 1] : null;
  const pinnedIndex = events.findIndex((event) => event.id === baselineKey);
  const pinned = pinnedIndex >= 0 ? events[pinnedIndex] : null;
  const shown = events.slice(0, cursor).reverse().slice(0, 4);
  const select = (next: number) => setCursorKey(next > 0 ? events[next - 1]?.id ?? null : "");
  const percent = (at: number) => Math.max(0, Math.min(100, (at - start) / OVERNIGHT_MS * 100));
  const compare = (event: ReplayObservation | null) => event ? event.title + " · " + eventLabels[event.kind] : "";

  const usage = (event: ReplayObservation) => {
    const { tokens, tools } = recordedSessionUsage(sessionIndex.get(event.sessionId));
    return (tokens === null ? "Token total unavailable" : tokens.toLocaleString("en-US") + " tokens") +
      (tools === null ? "" : " · " + tools.toLocaleString("en-US") + " tool calls");
  };

  return (
    <section className={styles.card} aria-labelledby={id}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>{demo ? "SAMPLE REPLAY" : "OBSERVED ACTIVITY"}</p>
          <h2 id={id}>Overnight replay</h2>
          <p className={styles.muted}>Recorded starts and latest activity in the 12 hours ending {clock(now)}. Gaps don’t tell us what happened between them.</p>
        </div>
        <span className={styles.count}>{events.length} {events.length === 1 ? "observation" : "observations"}</span>
      </header>
      {!events.length ? <p className={styles.empty}>No observations in this window. This does not mean no work ran.</p> : <>
        {highest && <div className={styles.comparison}>
          <div><strong>Highest recorded session total</strong><p>{highest.event.title} · {highest.tokens.toLocaleString("en-US")} tokens</p></div>
          <button type="button" onClick={() => select(highest.index + 1)}>Jump to observation</button>
        </div>}
        <div className={styles.track} aria-hidden="true">
          <div className={styles.rail} />
          {events.map((event) => <i key={event.id} className={event.id === current?.id ? styles.selected : styles.dot} style={{ left: percent(event.at) + "%" }} />)}
          {ticks.map((tick) => <small key={tick} style={{ left: (tick / 12 * 100) + "%" }}>{clock(start + tick * 3_600_000)}</small>)}
        </div>
        <div className={styles.scrubber}>
          <label htmlFor={id + "-scrub"}>Scrub recorded observations</label>
          <input id={id + "-scrub"} type="range" min={0} max={events.length} value={cursor}
            aria-valuetext={current ? clock(current.at) + " · " + compare(current) : "Start of window"}
            onChange={(event) => select(Number(event.target.value))} />
          <div className={styles.controls}>
            <button type="button" onClick={() => select(cursor - 1)} disabled={cursor === 0}>Previous</button>
            <button type="button" onClick={() => select(cursor + 1)} disabled={cursor === events.length}>Next</button>
            <button type="button" onClick={() => setBaselineKey(current?.id ?? null)}
              disabled={!current || current.id === pinned?.id}>Set comparison point</button>
          </div>
        </div>
        {current && <div className={styles.comparison}>
          <div><strong>Whole-session totals</strong><p>{current.title} · {usage(current)}</p></div>
          <p className={styles.muted}>Current recorded totals, not usage at the selected time.</p>
        </div>}
        {pinned && <div className={styles.comparison}>
          <strong>Compare observations</strong>
          <button type="button" onClick={() => setBaselineKey(null)}>Clear comparison</button>
          <p><b>Pinned · {clock(pinned.at)}</b> {compare(pinned)} · {usage(pinned)}</p>
          <p><b>Selected · {current ? clock(current.at) : clock(start)}</b> {current ? compare(current) + " · " + usage(current) : "Window start"}</p>
        </div>}
        <ol className={styles.events} aria-label="Observations at or before the selected time">
          {shown.map((event) => <li key={event.id}>
            <div><span className={styles.muted}>{clock(event.at)} · {eventLabels[event.kind]}</span><b>{event.title}</b></div>
            <button type="button" onClick={() => onInspect(event.sessionId)} aria-label={"Inspect " + event.title}>Inspect</button>
          </li>)}
        </ol>
        {!shown.length && <p className={styles.muted}>No observations at the start of this window.</p>}
      </>}
    </section>
  );
}
