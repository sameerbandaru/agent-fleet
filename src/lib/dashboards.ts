import type { LibrarySpec } from "@openuidev/lang-core";
import librarySpec from "@/generated/spec.json";
import { dataTools } from "./data-tools";
import { openui, userId } from "./openui";
import { dashboardPromptOptions } from "./prompt-options";

const library = { ...librarySpec } as LibrarySpec & { promptOptions?: unknown };
delete library.promptOptions;

export const dashboards = openui.defineDashboard({
  library,
  model: process.env.OPENUI_DASHBOARD_MODEL || "google/gemini-4-neon-free",
  tools: dataTools,
  promptOptions: dashboardPromptOptions,
  instructions:
    "Agent Fleet Cockpit is a single-owner operations board for local coding agents. The reader is a developer who wants to know what needs attention, where tokens went, and which sessions to review. Be concise, evidence-driven, and never invent numbers.",
  maxToolRounds: 8,
  reasoningEffort: "low",
});

export const dashboardContext = { userId };