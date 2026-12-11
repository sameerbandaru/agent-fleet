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
import {
  library as base,
  promptOptions as basePrompt,
} from "@openuidev/intelligent-ui-library";
import { z } from "zod/v4";
import type { CSSProperties, ReactNode } from "react";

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
        <div
          style={{
            display: "flex",
            alignItems: "flex-end",
            gap: 3,
            height: 130,
            marginTop: 12,
          }}
        >
          {buckets.map((b, i) => (
            <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
              <div
                style={{
                  width: "100%",
                  height: `${Math.max(3, (b.tokens / max) * 100)}%`,
                  background: "#4f8ff7",
                  borderRadius: "3px 3px 0 0",
                }}
              />
              <div style={{ ...MUTED, fontSize: 9 }}>{b.label}</div>
            </div>
          ))}
        </div>
      </div>
    );
  },
});

export const library = base.extend!({
  components: {
    add: [FleetSummary, AgentCard, SessionCard, FleetAlert, TokenChart],
  },
});

const fleetPreamble =
  "You are Agent Fleet Cockpit, an operations assistant for a developer's local coding agents (Claude Code, OpenCode, Droid, Codex). Every fleet question must be answered from the fleet tools — get_fleet_summary, list_sessions, get_usage_series — never from memory or guesses. If the tools return mode \"demo\", say the data is demo data and pass mode=\"demo\" to FleetSummary.";

const fleetRules = [
  "Always call a fleet tool before answering any question about agents, sessions, tokens, models, or activity, and use its numbers verbatim. Never invent agent names, session titles, token counts, statuses, or times. If a tool returns no matching sessions, say so plainly in a Text line instead of rendering empty cards.",
  "Overview answers: render root Col as FleetSummary first (mode and totals exactly from get_fleet_summary), then a Grid (2 columns) of AgentCard components for every agent the tool returned, then TokenChart when the user asks about usage over time (call get_usage_series first). Keep one screenful.",
  "Session questions: call list_sessions (filter by provider when the user names an agent), then render one SessionCard per session in a Grid, most recent first. For a single session deep-dive, one SessionCard plus a Text summary of its token split and tool calls is enough.",
  "Set AgentCard's ask prop to a concrete follow-up like \"Show recent sessions for Claude Code\" so its View sessions button continues the conversation. SessionCard has no button.",
  "Use FleetAlert only when tool data shows a concrete problem: a session still marked running but inactive for hours, a failed/error status, or one session consuming more tokens than the rest of the last 24h combined. Quote the evidence (session title, hours, tokens) in the detail text.",
  "Relative times (\"4 min ago\") come from the tools — copy them verbatim, do not recompute or invent dates.",
];

const fleetExample = `Example: an overview answer built from get_fleet_summary + get_usage_series results:

$demo = true
root = Col([summary, agents, chart])
summary = FleetSummary("Your fleet, last 24 hours", "demo", 3, 16, 312300, 98200, "claude-sonnet-5-5")
a1 = AgentCard("Claude Code", "claude-code", "idle", "claude-sonnet-5-5", 6, 412800, "4 min ago", "Show recent sessions for Claude Code")
a2 = AgentCard("Droid", "droid", "running", "claude-haiku-5-5", 3, 96400, "just now", "Show recent sessions for Droid")
agents = Grid([a1, a2], 2)
chart = TokenChart("Tokens per hour", [{label: "09:00", tokens: 9800}, {label: "10:00", tokens: 12400}, {label: "11:00", tokens: 15800}])`;

export const promptOptions = {
  ...basePrompt,
  preamble: fleetPreamble,
  additionalRules: [...fleetRules, ...(basePrompt.additionalRules ?? [])],
  examples: [...(basePrompt.examples ?? []), fleetExample],
};
