"use client";

/**
 * Entry point for `openui generate src/lib/library.tsx --spec`, which writes
 * both exports to `src/generated/spec.json`.
 *
 * Agent Fleet customization: the intelligent-ui base library, extended with
 * fleet components, plus triage-style prompt rules that force every answer
 * through the fleet tools first and never invent numbers.
 */
import { defineComponent, useTriggerAction } from "@openuidev/react-lang";
import { library as base } from "@openuidev/intelligent-ui-library";
import { z } from "zod/v4";
import type { CSSProperties } from "react";
import {
  ActionRow,
  AgentPulse,
  BudgetGauge,
  ComparisonTable,
  FleetBrief,
  InsightCallout,
  SessionTable,
  SpendChart,
  Timeline,
  TriageCard,
  TriageQueue,
} from "./fleet-components";

const PANEL: CSSProperties = {
  border: "1px solid #3a405c",
  background: "#232738",
  borderRadius: 12,
  padding: 16,
};
const MUTED: CSSProperties = { color: "#9aa3b8", fontSize: 12 };
const TITLE: CSSProperties = { color: "#e8ecf4", fontWeight: 700, fontSize: 15 };

function fmt(n?: number): string {
  if (n === undefined || n === null) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(Math.round(n));
}

const FleetSummary = defineComponent({
  name: "FleetSummary",
  description:
    "Fleet totals header for an overview answer: active agents, sessions in the last 24h, tokens in/out, top model. Use once at the top, values exactly as returned by get_fleet_summary.",
  props: z.object({
    title: z.string().optional().describe('e.g. "Your fleet, last 24 hours"'),
    mode: z.enum(["live", "demo"]).optional().describe("Data source — always pass the mode the fleet tools returned"),
    agentsActive: z.number(),
    sessions24h: z.number(),
    tokensIn: z.number(),
    tokensOut: z.number(),
    topModel: z.string().optional(),
  }),
  component: function FleetSummaryView({ props }) {
    const stats: Array<[string, string]> = [
      ["Active agents", String(props.agentsActive ?? 0)],
      ["Sessions (24h)", String(props.sessions24h ?? 0)],
      ["Tokens in", fmt(props.tokensIn)],
      ["Tokens out", fmt(props.tokensOut)],
      ["Top model", props.topModel ?? "—"],
    ];
    return (
      <div style={PANEL}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <div style={TITLE}>{props.title ?? "Agent fleet"}</div>
          {props.mode === "demo" ? (
            <span style={{ ...MUTED, border: "1px solid #8a6d2f", borderRadius: 999, padding: "1px 8px", color: "#f5c542" }}>
              Demo data
            </span>
          ) : (
            <span style={MUTED}>Live data</span>
          )}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 20, marginTop: 12 }}>
          {stats.map(([label, value]) => (
            <div key={label}>
              <div style={{ fontSize: 20, fontWeight: 800, color: "#e8ecf4" }}>{value}</div>
              <div style={MUTED}>{label}</div>
            </div>
          ))}
        </div>
      </div>
    );
  },
});

const AgentCard = defineComponent({
  name: "AgentCard",
  description:
    "One coding agent in the fleet: name, provider, status, current model, sessions and tokens in 24h, last activity. Its button asks a follow-up about this agent.",
  props: z.object({
    name: z.string(),
    provider: z.string(),
    status: z.enum(["running", "idle", "offline"]).optional(),
    model: z.string().optional(),
    sessions24h: z.number().optional(),
    tokens: z.number().optional(),
    lastActive: z.string().optional(),
    ask: z
      .string()
      .optional()
      .describe('Follow-up question sent when the button is tapped, e.g. "Show recent sessions for Claude Code"'),
  }),
  component: function AgentCardView({ props }) {
    const triggerAction = useTriggerAction();
    const dot =
      props.status === "running" ? "#3fb96f" : props.status === "idle" ? "#f5a623" : "#6b7280";
    return (
      <div style={{ ...PANEL, minWidth: 220, flex: "1 1 220px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ width: 9, height: 9, borderRadius: 999, background: dot, display: "inline-block" }} />
          <span style={{ ...TITLE, fontSize: 14 }}>{props.name}</span>
          <span style={MUTED}>{props.status ?? "unknown"}</span>
        </div>
        <div style={{ ...MUTED, marginTop: 8, lineHeight: 1.7 }}>
          <div>Provider: {props.provider}</div>
          {props.model ? <div>Model: {props.model}</div> : null}
          <div>Sessions (24h): {props.sessions24h ?? 0}</div>
          <div>Tokens (24h): {fmt(props.tokens)}</div>
          <div>Last active: {props.lastActive ?? "—"}</div>
        </div>
        <button
          type="button"
          onClick={() => triggerAction(props.ask ?? `Show recent sessions for ${props.name}`)}
          style={{
            marginTop: 12,
            background: "#2f6fed",
            color: "#fff",
            border: 0,
            borderRadius: 8,
            padding: "6px 12px",
            cursor: "pointer",
            fontWeight: 600,
          }}
        >
          View sessions
        </button>
      </div>
    );
  },
});

const SessionCard = defineComponent({
  name: "SessionCard",
  description:
    "One agent session: title, provider, model, status, token totals, tool calls, when it started, and where it ran. Values exactly as returned by list_sessions.",
  props: z.object({
    title: z.string(),
    provider: z.string(),
    model: z.string().optional(),
    status: z.string().optional(),
    tokensIn: z.number().optional(),
    tokensOut: z.number().optional(),
    toolCalls: z.number().optional(),
    startedLabel: z.string().optional(),
    cwd: z.string().optional(),
  }),
  component: function SessionCardView({ props }) {
    const rows: Array<[string, string]> = [
      ["Provider", props.provider],
      ["Model", props.model ?? "—"],
      ["Status", props.status ?? "—"],
      ["Tokens in/out", `${fmt(props.tokensIn)} / ${fmt(props.tokensOut)}`],
      ["Tool calls", String(props.toolCalls ?? 0)],
      ["Started", props.startedLabel ?? "—"],
    ];
    if (props.cwd) rows.push(["Directory", props.cwd]);
    return (
      <div style={{ ...PANEL, minWidth: 240, flex: "1 1 240px" }}>
        <div style={{ ...TITLE, fontSize: 14 }}>{props.title}</div>
        <div style={{ marginTop: 8, lineHeight: 1.7, ...MUTED }}>
          {rows.map(([k, v]) => (
            <div key={k}>
              {k}: <span style={{ color: "#e8ecf4" }}>{v}</span>
            </div>
          ))}
        </div>
      </div>
    );
  },
});

const FleetAlert = defineComponent({
  name: "FleetAlert",
  description:
    "A warning card for a stuck, failed, or unusually expensive session or agent. Use sparingly, only with evidence from tool data.",
  props: z.object({
    title: z.string(),
    detail: z.string(),
    severity: z.enum(["info", "warning", "danger"]).optional(),
  }),
  component: function FleetAlertView({ props }) {
    const color =
      props.severity === "danger" ? "#f27d8d" : props.severity === "warning" ? "#f5c542" : "#7fb2f0";
    return (
      <div
        style={{
          display: "flex",
          gap: 10,
          border: `1px solid ${color}`,
          borderLeft: `4px solid ${color}`,
          borderRadius: 10,
          padding: "10px 14px",
          background: "#232738",
        }}
      >
        <div>
          <div style={{ fontWeight: 700, color, fontSize: 14 }}>{props.title}</div>
          <div style={{ ...MUTED, marginTop: 2 }}>{props.detail}</div>
        </div>
      </div>
    );
  },
});

const TokenChart = defineComponent({
  name: "TokenChart",
  description:
    "Bar chart of tokens per hour bucket, newest last. Pass buckets exactly as returned by get_usage_series.",
  props: z.object({
    title: z.string().optional(),
    buckets: z.array(z.object({ label: z.string(), tokens: z.number() })),
  }),
  component: function TokenChartView({ props }) {
    const buckets = props.buckets ?? [];
    const max = Math.max(1, ...buckets.map((b) => b.tokens));
    return (
      <div style={PANEL}>
        <div style={TITLE}>{props.title ?? "Token usage"}</div>
        {buckets.length === 0 ? (
          <p style={MUTED}>No token usage to show.</p>
        ) : (
          <dl style={{ display: "grid", gap: 12, margin: "12px 0 0", maxHeight: 360, overflowY: "auto" }}>
            {buckets.map((bucket, index) => (
              <div key={`${bucket.label}-${index}`} style={{ display: "grid", gap: 4 }}>
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "2px 8px" }}>
                  <dt style={{ ...MUTED, fontSize: 12, overflowWrap: "anywhere" }}>{bucket.label}</dt>
                  <dd style={{ color: TITLE.color, margin: 0, fontSize: 12 }}>{bucket.tokens.toLocaleString()} tokens</dd>
                </div>
                <div aria-hidden="true" style={{ height: 8, borderRadius: 4, overflow: "hidden", background: "var(--fleet-border, #d9e2ef)" }}>
                  <div style={{ width: `${Math.max(0, (bucket.tokens / max) * 100)}%`, height: 8, borderRadius: 4, background: "#4f8ff7" }} />
                </div>
              </div>
            ))}
          </dl>
        )}
      </div>
    );
  },
});

export const library = base.extend!({
  components: {
    add: [
      FleetSummary,
      AgentCard,
      SessionCard,
      FleetAlert,
      TokenChart,
      FleetBrief,
      TriageQueue,
      TriageCard,
      AgentPulse,
      InsightCallout,
      SessionTable,
      SpendChart,
      BudgetGauge,
      ComparisonTable,
      Timeline,
      ActionRow,
    ],
  },
});

export { dashboardPromptOptions, promptOptions } from "./prompt-options";
