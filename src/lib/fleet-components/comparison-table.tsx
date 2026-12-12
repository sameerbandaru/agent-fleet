"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { formatCompact, formatUsd, mutedStyle, panelStyle, titleStyle } from "../fleet-theme";

export const ComparisonTable = defineComponent({
  name: "ComparisonTable",
  description: "Provider or model comparison rows from get_agent_comparison.",
  props: z.object({
    title: z.string().optional(),
    rows: z.array(
      z.object({
        label: z.string(),
        sessions: z.number(),
        tokens: z.number(),
        costUsd: z.number().nullable().optional(),
        tokensPerSession: z.number().optional(),
      }),
    ),
  }),
  component: function ComparisonTableView({ props }) {
    const rows = props.rows ?? [];
    return (
      <div style={panelStyle}>
        {props.title ? <div style={{ ...titleStyle, marginBottom: 12 }}>{props.title}</div> : null}
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left", color: "var(--fleet-muted, #9aa3b8)" }}>
              <th style={{ padding: "6px 8px" }}>Provider</th>
              <th style={{ padding: "6px 8px", textAlign: "right" }}>Sessions</th>
              <th style={{ padding: "6px 8px", textAlign: "right" }}>Tokens</th>
              <th style={{ padding: "6px 8px", textAlign: "right" }}>Tokens/session</th>
              <th style={{ padding: "6px 8px", textAlign: "right" }}>Est. cost</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} style={{ borderTop: "1px solid var(--fleet-border, #2a3042)" }}>
                <td style={{ padding: "8px" }}>{row.label}</td>
                <td style={{ padding: "8px", textAlign: "right" }}>{row.sessions}</td>
                <td style={{ padding: "8px", textAlign: "right" }}>{formatCompact(row.tokens)}</td>
                <td style={{ padding: "8px", textAlign: "right" }}>
                  {formatCompact(row.tokensPerSession)}
                </td>
                <td style={{ padding: "8px", textAlign: "right" }}>{formatUsd(row.costUsd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? (
          <div style={{ ...mutedStyle, padding: 16 }}>No comparison data.</div>
        ) : null}
      </div>
    );
  },
});