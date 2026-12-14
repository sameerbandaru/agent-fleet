"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { useFleetActions } from "../fleet-action-context";
import { buttonStyle } from "../fleet-theme";
import { resolveBoardAction } from "../board-action";

export const ActionRow = defineComponent({
  name: "ActionRow",
  description:
    "Buttons that open a session by ID, open a provider’s sessions, or ask an explicit follow-up. Set exactly one target.",
  props: z.object({
    actions: z.array(
      z.object({
        label: z.string(),
        prompt: z.string().optional(),
        sessionId: z.string().optional(),
        provider: z.string().optional(),
        variant: z.enum(["primary", "ghost", "danger"]).optional(),
      }),
    ),
  }),
  component: function ActionRowView({ props }) {
    const handlers = useFleetActions();
    if (!handlers) return null;
    const actions = (props.actions ?? []).flatMap((action) => {
      const target = resolveBoardAction(action);
      const run = target?.kind === "session" && handlers.openSession
        ? () => handlers.openSession?.(target.id)
        : target?.kind === "provider" && handlers.showInBoard
          ? () => handlers.showInBoard?.({ provider: target.id })
          : target?.kind === "prompt" && handlers.ask
            ? () => handlers.ask?.(target.text)
            : null;
      return run ? [{ ...action, run }] : [];
    });
    if (!actions.length) return null;
    return (
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {actions.map((action, i) => (
          <button
            key={`${action.label}-${i}`}
            type="button"
            style={buttonStyle(action.variant ?? "ghost")}
            onClick={action.run}
          >
            {action.label}
          </button>
        ))}
      </div>
    );
  },
});