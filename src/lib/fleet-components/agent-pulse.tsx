"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { useFleetActions } from "../fleet-action-context";
import {
  buttonStyle,
  formatCompact,
  formatUsd,
  mutedStyle,
  panelStyle,
  titleStyle,
} from "../fleet-theme";

export const AgentPulse = defineComponent({
  name: "AgentPulse",
  description: "One agent's live status, sessions, tokens, cost, and last activity.",
  props: z.object({
    name: z.string(),
    provider: z.string(),
    status: z.enum(["running", "idle", "offline"]),
    model: z.string().nullable().optional(),
    sessions24h: z.number().optional(),
    tokens: z.number().optional(),
    costUsd: z.number().nullable().optional(),
    lastActive: z.string().optional(),
    machineName: z.string().nullable().optional(),
  }),
  component: function AgentPulseView({ props }) {
    const actions = useFleetActions();
    const dot =
      props.status === "running"
        ? "var(--fleet-success, #3fb96f)"
        : props.status === "idle"
          ? "var(--fleet-warning, #f5c542)"
          : "var(--fleet-muted, #6b7280)";
    return (
      <div style={{ ...panelStyle, minWidth: 220 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: 999,
              background: dot,
              display: "inline-block",
            }}
          />
          <span style={titleStyle}>{props.name}</span>
          <span style={mutedStyle}>{props.status}</span>
        </div>
        <div style={{ ...mutedStyle, marginTop: 10, lineHeight: 1.8 }}>
          <div>Model: {props.model ?? "—"}</div>
          <div>Sessions: {props.sessions24h ?? 0}</div>
          <div>Tokens: {formatCompact(props.tokens)}</div>
          {props.costUsd !== undefined && props.costUsd !== null ? (
            <div>Est. cost: {formatUsd(props.costUsd)}</div>
          ) : null}
          <div>Last active: {props.lastActive ?? "—"}</div>
          {props.machineName ? <div>Machine: {props.machineName}</div> : null}
        </div>
        {actions?.showInBoard ? (
          <button
            type="button"
            style={{ ...buttonStyle(), marginTop: 12 }}
            onClick={() => actions.showInBoard!({ provider: props.provider })}
          >
            Filter sessions
          </button>
        ) : null}
      </div>
    );
  },
});