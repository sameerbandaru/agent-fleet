"use client";

import { useEffect, useState } from "react";
import { parseTokenCount, planBudget } from "@/lib/budget-reserve";

export type BudgetReserveProps = {
  todayTokens: number | null;
  dailyBudget: number | null;
  demo: boolean;
  onSaveBudget?: (limit: number) => void;
  busy?: boolean;
};

const count = (value: number) => value.toLocaleString("en-US");

export function BudgetReserve({ todayTokens, dailyBudget, demo, onSaveBudget, busy }: BudgetReserveProps) {
  const [draft, setDraft] = useState({ allocation: "", reserve: "0" });
  const [restored, setRestored] = useState("");
  const [localOnly, setLocalOnly] = useState(false);
  const [limitInput, setLimitInput] = useState("");
  const [confirmLimit, setConfirmLimit] = useState(false);
  const [rangeFloor, setRangeFloor] = useState(0);
  const key = `agent-fleet-budget-plan:${demo ? "demo" : "live"}`;

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const stored = localStorage.getItem(key);
        const saved: unknown = stored ? JSON.parse(stored) : null;
        if (saved && typeof saved === "object" && "allocation" in saved && "reserve" in saved &&
            typeof saved.allocation === "string" && typeof saved.reserve === "string") {
          setDraft({ allocation: saved.allocation, reserve: saved.reserve });
          setRangeFloor(parseTokenCount(saved.reserve) ?? 0);
        } else {
          setDraft({ allocation: "", reserve: "0" });
          setRangeFloor(0);
        }
      } catch {
        setLocalOnly(true);
      }
      setRestored(key);
    });
  }, [key]);

  function change(patch: Partial<typeof draft>) {
    const next = { ...draft, ...patch };
    setDraft(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      setLocalOnly(true);
    }
  }

  const allocation = parseTokenCount(draft.allocation);
  const reserve = parseTokenCount(draft.reserve);
  const rangeMax = Math.max(dailyBudget ?? 1_000_000, rangeFloor, 1);
  const plan = planBudget(todayTokens, dailyBudget, allocation, reserve);
  const proposedLimit = parseTokenCount(limitInput);

  return (
    <section className="box budget-reserve" aria-labelledby="budget-reserve-title">
      <h2 id="budget-reserve-title">Budget reserve</h2>
      <p>Check whether the next run fits before you start it.</p>
      <dl className="reserve-totals">
        <div><dt>Recorded today</dt><dd>{todayTokens === null ? "Unavailable" : `${count(todayTokens)} tokens`}</dd></div>
        <div><dt>Daily alert limit</dt><dd>{dailyBudget === null ? "Not set" : `${count(dailyBudget)} tokens`}</dd></div>
      </dl>
      <fieldset disabled={restored !== key}>
        <legend>Try a plan</legend>
        <label>Planned run tokens
          <input inputMode="numeric" placeholder="e.g. 150000" value={draft.allocation} onChange={(e) => change({ allocation: e.target.value })} />
        </label>
        <label>Tokens to keep in reserve
          <input inputMode="numeric" value={draft.reserve} onChange={(e) => {
            const value = e.target.value;
            setRangeFloor(parseTokenCount(value) ?? 0);
            change({ reserve: value });
          }} />
        </label>
        <label>Adjust reserve tokens
          <input
            type="range"
            min={0}
            max={rangeMax}
            step={1}
            value={reserve ?? 0}
            aria-valuetext={`${count(reserve ?? 0)} tokens`}
            onChange={(e) => change({ reserve: e.target.value })}
          />
        </label>
      </fieldset>
      <p role="status" aria-atomic="true">
        {plan
          ? <><strong>{count(Math.abs(plan.headroom))} tokens {plan.headroom < 0 ? "over the limit" : "left after reserve"}</strong><br />{count(plan.projected)} projected used + {count(plan.reserve)} planned reserve.</>
          : todayTokens === null
            ? "Today's usage is unavailable. A plan would not be reliable yet."
            : dailyBudget === null
              ? "Set a daily alert limit to see what fits."
              : "Enter whole token counts within the supported range."}
      </p>
      <small>{localOnly ? "This plan lasts until you leave this page." : "This plan is saved in this browser only."} It does not reserve tokens or stop an agent.</small>
      {onSaveBudget && (
        <section aria-labelledby="daily-monitoring-title">
          <h3 id="daily-monitoring-title">Daily monitoring</h3>
          <p>Agent Fleet shows a warning in the inbox at 80% of this limit. It never blocks or stops a run.</p>
          <p>{demo ? "Sandbox limits stay in this browser." : "Saving updates the monitoring limit for this workspace."} Your plan above never changes the limit.</p>
          <form onSubmit={(e) => {
            e.preventDefault();
            if (!busy && proposedLimit && proposedLimit !== dailyBudget) {
              if (confirmLimit) {
                onSaveBudget(proposedLimit);
                setConfirmLimit(false);
              } else setConfirmLimit(true);
            }
          }}>
            <dl className="reserve-totals">
              <div><dt>Current limit</dt><dd>{dailyBudget === null ? "Not set" : `${count(dailyBudget)} tokens`}</dd></div>
              <div><dt>Proposed limit</dt><dd>{proposedLimit ? `${count(proposedLimit)} tokens` : "Not entered"}</dd></div>
            </dl>
            <label>New daily alert limit in tokens
              <input inputMode="numeric" value={limitInput} disabled={busy} onChange={(e) => {
                setLimitInput(e.target.value);
                setConfirmLimit(false);
              }} />
            </label>
            {confirmLimit && proposedLimit && (
              <p role="status">If saved, the inbox warning starts at {count(proposedLimit - Math.floor(proposedLimit / 5))} recorded tokens.</p>
            )}
            <button className="outline" disabled={busy || !proposedLimit || proposedLimit === dailyBudget}>
              {confirmLimit ? "Confirm alert limit" : "Review limit change"}
            </button>
            {confirmLimit && (
              <button type="button" className="outline" disabled={busy} onClick={() => setConfirmLimit(false)}>Cancel</button>
            )}
          </form>
        </section>
      )}
    </section>
  );
}
