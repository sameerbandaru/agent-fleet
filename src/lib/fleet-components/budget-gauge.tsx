"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { formatCompact, mutedStyle, panelStyle, titleStyle } from "../fleet-theme";

export const BudgetGauge = defineComponent({
  name: "BudgetGauge",
  description: "Daily token budget usage and projected end-of-day state.",
  props: z.object({
    used: z.number(),
    budget: z.number().nullable().optional(),
    projected: z.number().optional(),
    label: z.string().optional(),
  }),
  component: function BudgetGaugeView({ props }) {
    const percent = props.budget ? Math.round((props.used / props.budget) * 100) : null;
    const color =
      percent === null
        ? "var(--fleet-info, #60a5fa)"
        : percent >= 100
          ? "var(--fleet-danger, #f27d8d)"
          : percent >= 80
            ? "var(--fleet-warning, #f5c542)"
            : "var(--fleet-success, #3fb96f)";
    return (
      <div style={panelStyle}>
        <div style={titleStyle}>{props.label ?? "Daily budget"}</div>
        {percent === null ? (
          <div style={{ ...mutedStyle, marginTop: 8 }}>No budget set.</div>
        ) : (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10 }}>
              <span style={{ fontSize: 22, fontWeight: 800 }}>{percent}%</span>
              <span style={mutedStyle}>
                {formatCompact(props.used)} / {formatCompact(props.budget)}
              </span>
            </div>
            <div
              style={{
                height: 8,
                background: "var(--fleet-panel-2, #1a1f2e)",
                borderRadius: 999,
                marginTop: 8,
              }}
            >
              <div
                style={{
                  width: `${Math.min(100, percent)}%`,
                  height: "100%",
                  background: color,
                  borderRadius: 999,
                }}
              />
            </div>
            {props.projected !== undefined ? (
              <div style={{ ...mutedStyle, marginTop: 8 }}>
                Projected: {formatCompact(props.projected)} tokens
              </div>
            ) : null}
          </>
        )}
      </div>
    );
  },
});