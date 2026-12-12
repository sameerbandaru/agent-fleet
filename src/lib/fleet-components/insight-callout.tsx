"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { mutedStyle, panelStyle, severityColor, titleStyle } from "../fleet-theme";

export const InsightCallout = defineComponent({
  name: "InsightCallout",
  description: "A short, evidence-backed observation or recommendation.",
  props: z.object({
    title: z.string(),
    detail: z.string(),
    severity: z.enum(["info", "warning", "danger"]).optional(),
  }),
  component: function InsightCalloutView({ props }) {
    const color = severityColor(props.severity);
    return (
      <div style={{ ...panelStyle, borderLeft: `4px solid ${color}` }}>
        <div style={{ ...titleStyle, color }}>{props.title}</div>
        <div style={{ ...mutedStyle, marginTop: 4, lineHeight: 1.6 }}>{props.detail}</div>
      </div>
    );
  },
});