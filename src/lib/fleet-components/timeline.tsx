"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { mutedStyle, panelStyle, titleStyle } from "../fleet-theme";

export const Timeline = defineComponent({
  name: "Timeline",
  description: "A compact lifecycle timeline for a session or agent.",
  props: z.object({
    title: z.string().optional(),
    events: z.array(
      z.object({ label: z.string(), at: z.string(), detail: z.string().optional() }),
    ),
  }),
  component: function TimelineView({ props }) {
    const events = props.events ?? [];
    return (
      <div style={panelStyle}>
        {props.title ? <div style={{ ...titleStyle, marginBottom: 10 }}>{props.title}</div> : null}
        <div style={{ display: "grid", gap: 10 }}>
          {events.map((event, i) => (
            <div key={`${event.label}-${i}`} style={{ display: "flex", gap: 10 }}>
              <div
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 999,
                  background: "var(--fleet-accent, #f97316)",
                  marginTop: 5,
                }}
              />
              <div>
                <div style={{ fontSize: 13 }}>{event.label}</div>
                <div style={mutedStyle}>{new Date(event.at).toLocaleString()}</div>
                {event.detail ? <div style={mutedStyle}>{event.detail}</div> : null}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  },
});