"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { useFleetActions } from "../fleet-action-context";
import { buttonStyle } from "../fleet-theme";

export const ActionRow = defineComponent({
  name: "ActionRow",
  description:
    "A row of host-handled actions, such as asking a follow-up or opening a session.",
  props: z.object({
    actions: z.array(
      z.object({
        label: z.string(),
        prompt: z.string().optional(),
        sessionId: z.string().optional(),
        variant: z.enum(["primary", "ghost", "danger"]).optional(),
      }),
    ),
  }),
  component: function ActionRowView({ props }) {
    const handlers = useFleetActions();
    const actions = props.actions ?? [];
    if (!handlers) return null;
    return (
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {actions.map((action, i) => (
          <button
            key={`${action.label}-${i}`}
            type="button"
            style={buttonStyle(action.variant ?? "ghost")}
            onClick={() => {
              if (action.sessionId) handlers.openSession?.(action.sessionId);
              else if (action.prompt) handlers.ask?.(action.prompt);
            }}
          >
            {action.label}
          </button>
        ))}
      </div>
    );
  },
});