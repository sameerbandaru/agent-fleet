"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { useFleetActions } from "../fleet-action-context";
import { formatCompact, formatUsd, mutedStyle, panelStyle, titleStyle } from "../fleet-theme";

export const SpendChart = defineComponent({
  name: "SpendChart",
  description:
    "Bar chart of tokens or estimated cost over time. Pass series from get_spend_series.",
  props: z.object({
    title: z.string().optional(),
    series: z.array(
      z.object({
        label: z.string(),
        tokens: z.number(),
        costUsd: z.number().nullable().optional(),
        provider: z.string().optional(),
      }),
    ),
    mode: z.enum(["tokens", "cost"]).optional(),
  }),
  component: function SpendChartView({ props }) {
    const actions = useFleetActions();
    const mode = props.mode ?? "tokens";
    const series = props.series ?? [];
    const values = series.map((p) => (mode === "cost" ? p.costUsd ?? 0 : p.tokens));
    const max = Math.max(1, ...values);
    return (
      <div style={panelStyle}>
        <div style={titleStyle}>{props.title ?? "Usage"}</div>
        <div
          style={{
            display: "flex",
            alignItems: "flex-end",
            gap: 4,
            height: 160,
            marginTop: 16,
          }}
        >
          {series.map((point, i) => {
            const value = values[i];
            return (
              <button
                key={`${point.label}-${i}`}
                type="button"
                title={`${point.label}: ${mode === "cost" ? formatUsd(value) : formatCompact(value)}`}
                onClick={() =>
                  point.provider && actions?.showInBoard?.({ provider: point.provider })
                }
                style={{
                  flex: 1,
                  height: `${Math.max(3, (value / max) * 100)}%`,
                  background: "var(--fleet-accent, #f97316)",
                  border: 0,
                  borderRadius: "4px 4px 0 0",
                  cursor: point.provider ? "pointer" : "default",
                  opacity: value === 0 ? 0.25 : 1,
                }}
              />
            );
          })}
        </div>
        <div style={{ display: "flex", gap: 4, marginTop: 6 }}>
          {series.map((point, i) => (
            <div
              key={`${point.label}-${i}`}
              style={{ ...mutedStyle, flex: 1, textAlign: "center", fontSize: 9 }}
            >
              {i % Math.max(1, Math.ceil(series.length / 8)) === 0 ? point.label : ""}
            </div>
          ))}
        </div>
      </div>
    );
  },
});