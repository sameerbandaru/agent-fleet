"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { useFleetActions, type FleetActionHandlers } from "../fleet-action-context";
import {
  buttonStyle,
  formatCompact,
  formatUsd,
  labelStyle,
  mutedStyle,
  panelStyle,
  severityColor,
  titleStyle,
} from "../fleet-theme";

const reasonSchema = z.object({
  kind: z.string(),
  severity: z.enum(["critical", "high", "medium", "low", "info"]),
  title: z.string(),
  detail: z.string(),
  evidence: z.array(z.string()),
});

const itemSchema = z.object({
  id: z.string(),
  entityType: z.enum(["session", "agent", "fleet"]),
  title: z.string(),
  provider: z.string().optional(),
  model: z.string().nullable().optional(),
  status: z.string().optional(),
  tokens: z.number().optional(),
  costUsd: z.number().nullable().optional(),
  lastActivityAt: z.string().nullable().optional(),
  cwd: z.string().nullable().optional(),
  sessionId: z.string().optional(),
  agentId: z.string().optional(),
  severity: z.enum(["critical", "high", "medium", "low", "info"]),
  score: z.number().optional(),
  reasons: z.array(reasonSchema),
});

type TriageItemData = z.infer<typeof itemSchema>;

function TriageCardView({
  item,
  actions,
}: {
  item: TriageItemData;
  actions: FleetActionHandlers | null;
}) {
  const color = severityColor(item.severity);
  const demo = actions?.mode === "demo";
  const reasons = item.reasons ?? [];
  return (
    <div style={{ ...panelStyle, borderLeft: `4px solid ${color}` }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
        <div>
          <div style={labelStyle}>
            {item.severity} · {item.provider ?? item.entityType}
          </div>
          <div style={{ ...titleStyle, marginTop: 4 }}>{item.title}</div>
        </div>
        <div style={{ textAlign: "right", ...mutedStyle }}>
          {item.tokens !== undefined ? <div>{formatCompact(item.tokens)} tokens</div> : null}
          {item.costUsd !== undefined && item.costUsd !== null ? (
            <div>{formatUsd(item.costUsd)}</div>
          ) : null}
        </div>
      </div>
      {reasons.map((reason) => (
        <div key={reason.kind} style={{ marginTop: 10 }}>
          <div style={{ color, fontWeight: 600, fontSize: 13 }}>{reason.title}</div>
          <div style={{ ...mutedStyle, marginTop: 2, lineHeight: 1.6 }}>{reason.detail}</div>
        </div>
      ))}
      {actions ? (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
          {item.sessionId && actions.openSession ? (
            <button
              type="button"
              style={buttonStyle("primary")}
              onClick={() => actions.openSession!(item.sessionId!)}
            >
              Review
            </button>
          ) : null}
          {item.sessionId && actions.snoozeSession ? (
            <button
              type="button"
              style={{ ...buttonStyle(), opacity: demo ? 0.45 : 1 }}
              disabled={demo || actions.pending}
              title={demo ? "Demo mode: changes are disabled" : undefined}
              onClick={() => actions.snoozeSession!(item.sessionId!, 60)}
            >
              Snooze 1h
            </button>
          ) : null}
          {item.sessionId && actions.pinSession ? (
            <button
              type="button"
              style={{ ...buttonStyle(), opacity: demo ? 0.45 : 1 }}
              disabled={demo || actions.pending}
              title={demo ? "Demo mode: changes are disabled" : undefined}
              onClick={() => actions.pinSession!(item.sessionId!, true)}
            >
              Pin
            </button>
          ) : null}
          {actions.ask ? (
            <button
              type="button"
              style={buttonStyle()}
              onClick={() => actions.ask!(`Tell me about "${item.title}"`)}
            >
              Ask
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export const TriageCard = defineComponent({
  name: "TriageCard",
  description:
    "One prioritized triage item with evidence and actions. Prefer TriageQueue for lists.",
  props: itemSchema,
  component: function TriageCardComponent({ props }) {
    const actions = useFleetActions();
    return <TriageCardView item={props} actions={actions} />;
  },
});

export const TriageQueue = defineComponent({
  name: "TriageQueue",
  description:
    "Prioritized list of things needing attention. Pass items exactly as returned by get_triage_queue.",
  props: z.object({
    items: z.array(itemSchema),
    title: z.string().optional(),
    emptyText: z.string().optional(),
  }),
  component: function TriageQueueView({ props }) {
    const actions = useFleetActions();
    const items = props.items ?? [];
    return (
      <div style={{ display: "grid", gap: 12 }}>
        {props.title ? <div style={titleStyle}>{props.title}</div> : null}
        {items.length === 0 ? (
          <div style={{ ...panelStyle, ...mutedStyle }}>
            {props.emptyText ?? "Nothing needs attention right now."}
          </div>
        ) : (
          items.map((item) => <TriageCardView key={item.id} item={item} actions={actions} />)
        )}
        {items.length === 7 && actions?.ask ? (
          <button
            type="button"
            style={{ ...buttonStyle(), justifySelf: "start" }}
            onClick={() => actions.ask!("Show all sessions that need review")}
          >
            View all
          </button>
        ) : null}
      </div>
    );
  },
});