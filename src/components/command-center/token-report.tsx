import { useState } from "react";
import { ArrowRight, Lightbulb } from "lucide-react";
import type { FleetSession } from "@/lib/fleet-data";
import {
  defaultScope,
  investigate,
  scopes,
  type Scope,
} from "@/lib/session-insights";
import { tokens } from "@/lib/workspace";
import { estimateCostUsd } from "@/lib/pricing";
import { formatUsd, formatCompact } from "@/lib/format";

type Context = { s: FleetSession; sessions: FleetSession[] };
export function TokenSummary({ s, sessions }: Context) {
  const { multiple, inputShare } = investigate(
    s,
    sessions,
    defaultScope(s, sessions),
  );
  return (
    <>
      <h1>{formatCompact(tokens(s))} tokens</h1>
      <p>{s.title}</p>
      <div className="insight-pills">
        {inputShare !== null && (
          <span>{Math.round(inputShare * 100)}% input</span>
        )}
        {multiple !== null && <span>{multiple.toFixed(1)}× peer median</span>}
        <span>{s.toolCalls} tool calls</span>
      </div>
    </>
  );
}

export function TokenReport({
  s,
  sessions,
  scope,
  setScope,
  onHandoff,
}: Context & {
  scope: Scope;
  setScope: (next: Scope) => void;
  onHandoff: () => void;
}) {
  const data = investigate(s, sessions, scope);
  const [exact, toggle] = useState(false);
  const fmt = (n: number) =>
    exact || n < 1000
      ? n.toLocaleString(undefined, { maximumFractionDigits: 2 })
      : formatCompact(n);
  const rows = [
    ["Total tokens", tokens(s), data.typical],
    ["Tokens per message", data.perMessage, data.typicalPerMessage],
    ["Tool calls", s.toolCalls, data.callMedian],
  ] as const;
  return (
    <section className="report">
      <div className="line">
        <h2>{tokens(s).toLocaleString()} tokens</h2>
        <button onClick={() => toggle(!exact)}>
          {exact ? "Compact values" : "Full values"}
        </button>
      </div>
      {data.inputShare !== null ? (
        <div className="split-meter" aria-hidden>
          <i style={{ width: data.inputShare * 100 + "%" }} />
        </div>
      ) : (
        <p>No input or output tokens recorded.</p>
      )}
      <div className="split-cost">
        {[s.tokensIn, s.tokensOut].map((amount, i) => (
          <div key={i}>
            <span>{i ? "Output" : "Input"}</span>
            <strong>
              {fmt(amount)}
              {data.inputShare !== null
                ? " · " +
                  Math.round(
                    (i ? 1 - data.inputShare : data.inputShare) * 100,
                  ) +
                  "%"
                : ""}
            </strong>
            <small>
              {formatUsd(
                estimateCostUsd(s.model, i ? 0 : amount, i ? amount : 0),
              )}{" "}
              est.
            </small>
          </div>
        ))}
      </div>
      <small>
        {fmt(s.cacheTokens)} cache tokens shown separately. Estimates use the
        recorded model and exclude cache charges. A dash means unavailable.
      </small>
      <div className="line compare-heading">
        <h2>Compare with</h2>
        <select
          aria-label="Comparison group"
          value={scope}
          onChange={(e) => setScope(e.target.value as Scope)}
        >
          {Object.entries(scopes).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </div>
      {data.count ? (
        <>
          <small>
            {data.count} other recent{" "}
            {data.count === 1 ? "session" : "sessions"} with usage.{" "}
            {data.count < 3 ? "Small sample. " : ""}
            {data.share !== null &&
              "This session accounts for " +
                Math.round(data.share * 100) +
                "% of the combined tokens."}
          </small>
          <table>
            <thead>
              <tr>
                <th>Measure</th>
                <th>This session</th>
                <th>Median</th>
                <th>Ratio</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, value, base]) => (
                <tr key={label}>
                  <td>{label}</td>
                  <td>{value === null ? "—" : fmt(value)}</td>
                  <td>{base === null ? "—" : fmt(base)}</td>
                  <td>
                    {value !== null && base
                      ? (value / base).toFixed(1) + "×"
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <p>
          No other measured sessions in this group. Try a broader comparison.
        </p>
      )}
      <div className="advice">
        <strong>
          <Lightbulb /> What to check next
        </strong>
        {data.advice.map((a) => (
          <p key={a}>{a}</p>
        ))}
        <small>
          Based on session counts. Fleet cannot see commands or message
          contents.
        </small>
      </div>
      <button className="primary" onClick={onHandoff}>
        Prepare handoff <ArrowRight />
      </button>
    </section>
  );
}
