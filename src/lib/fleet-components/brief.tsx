"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { mutedStyle, panelStyle, titleStyle } from "../fleet-theme";

export const FleetBrief = defineComponent({
  name: "FleetBrief",
  description:
    "Header for a fleet board: headline, subhead, live/demo badge, and compact stats. Use once at the top.",
  props: z.object({
    headline: z.string(),
    subhead: z.string().optional(),
    mode: z.enum(["live", "demo"]).optional(),
    stats: z.array(z.object({ label: z.string(), value: z.string() })).optional(),
  }),
  component: function FleetBriefView({ props }) {
    return (
      <div
        style={{
          ...panelStyle,
          background:
            "linear-gradient(135deg, var(--fleet-panel, #141824), var(--fleet-panel-2, #1a1f2e))",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            alignItems: "baseline",
          }}
        >
          <div>
            <div style={{ ...titleStyle, fontSize: 24, letterSpacing: -0.5 }}>
              {props.headline}
            </div>
            {props.subhead ? (
              <div style={{ ...mutedStyle, marginTop: 6 }}>{props.subhead}</div>
            ) : null}
          </div>
          <span
            style={{
              ...mutedStyle,
              border: "1px solid var(--fleet-border, #2a3042)",
              borderRadius: 999,
              padding: "2px 10px",
              whiteSpace: "nowrap",
            }}
          >
            {props.mode === "demo" ? "Demo data" : "Live data"}
          </span>
        </div>
        {props.stats?.length ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 24, marginTop: 18 }}>
            {props.stats.map((s) => (
              <div key={s.label}>
                <div style={{ fontSize: 22, fontWeight: 800 }}>{s.value}</div>
                <div style={mutedStyle}>{s.label}</div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    );
  },
});