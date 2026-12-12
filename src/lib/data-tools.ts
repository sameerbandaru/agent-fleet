import type { DataTool } from "@openuidev/server";
import { z } from "zod/v4";
import {
  getAgentBreakdown,
  getAgentComparison,
  getBudgetStatus,
  getFleetOverview,
  getSessionDetail,
  getSessionTable,
  getSpendSeries,
  getTriageQueue,
} from "./triage";

const jsonSchema = (schema: z.ZodType) =>
  z.toJSONSchema(schema) as unknown as Record<string, unknown>;
const aborted = (signal: AbortSignal) => {
  if (signal.aborted) throw new Error("Aborted");
};

const triageArgs = z.object({
  includeReviewed: z.boolean().optional(),
  sinceHours: z.number().int().min(1).max(168).optional(),
});
const windowArgs = z.object({ windowHours: z.number().int().min(1).max(168).optional() });
const spendArgs = z.object({
  windowDays: z.number().int().min(1).max(30).optional(),
  groupBy: z.enum(["day", "provider"]).optional(),
});
const sessionTableArgs = z.object({
  provider: z.string().optional(),
  status: z.string().optional(),
  search: z.string().optional(),
  sort: z.enum(["started", "tokens", "tools"]).optional(),
  limit: z.number().int().min(1).max(100).optional(),
});
const detailArgs = z.object({ sessionId: z.string().min(1) });
const comparisonArgs = z.object({ windowDays: z.number().int().min(1).max(30).optional() });
const budgetArgs = z.object({ windowDays: z.number().int().min(1).max(30).optional() });

export const dataTools: Record<string, DataTool> = {
  get_triage_queue: {
    description:
      "Prioritized queue of sessions and agents that need attention today, with evidence, severity, and recommended actions. Use for morning briefs and triage boards.",
    parameters: jsonSchema(triageArgs),
    output: {
      mode: "demo",
      generatedAt: "2026-12-12T00:00:00.000Z",
      headline: "1 thing needs you",
      subhead: "0 critical · 1 high · 0 to review",
      stats: [{ label: "Needs attention", value: "1" }],
      counts: { critical: 0, high: 1, medium: 0, low: 0, info: 0 },
      items: [],
      pinned: [],
      sinceLastVisit: null,
      todayTokens: 1000,
      budget: null,
    },
    execute: async (args, _context, { signal }) => {
      aborted(signal);
      return getTriageQueue(triageArgs.parse(args));
    },
  },
  get_fleet_overview: {
    description: "Fleet KPI totals, per-agent status, and recent sessions for a time window.",
    parameters: jsonSchema(windowArgs),
    output: {
      mode: "demo",
      generatedAt: "2026-12-12T00:00:00.000Z",
      windowHours: 24,
      summary: {},
      stats: [],
      agents: [],
      sessions: [],
    },
    execute: async (args, _context, { signal }) => {
      aborted(signal);
      return getFleetOverview(windowArgs.parse(args));
    },
  },
  get_agent_breakdown: {
    description:
      "Per-agent sessions, tokens, estimated cost, status, and last activity for a time window.",
    parameters: jsonSchema(windowArgs),
    output: {
      mode: "demo",
      generatedAt: "2026-12-12T00:00:00.000Z",
      windowHours: 24,
      agents: [],
    },
    execute: async (args, _context, { signal }) => {
      aborted(signal);
      return getAgentBreakdown(windowArgs.parse(args));
    },
  },
  get_spend_series: {
    description: "Token and estimated-cost series grouped by day or provider for charts.",
    parameters: jsonSchema(spendArgs),
    output: {
      mode: "demo",
      generatedAt: "2026-12-12T00:00:00.000Z",
      windowDays: 7,
      groupBy: "day",
      series: [],
    },
    execute: async (args, _context, { signal }) => {
      aborted(signal);
      return getSpendSeries(spendArgs.parse(args));
    },
  },
  get_session_table: {
    description: "Filterable, sortable session rows with token, tool, cost, and triage state.",
    parameters: jsonSchema(sessionTableArgs),
    output: {
      mode: "demo",
      generatedAt: "2026-12-12T00:00:00.000Z",
      count: 0,
      rows: [],
    },
    execute: async (args, _context, { signal }) => {
      aborted(signal);
      return getSessionTable(sessionTableArgs.parse(args));
    },
  },
  get_session_detail: {
    description: "One session's full detail, triage state, cost estimate, and timeline.",
    parameters: jsonSchema(detailArgs),
    output: { mode: "demo", found: false },
    execute: async (args, _context, { signal }) => {
      aborted(signal);
      const { sessionId } = detailArgs.parse(args);
      return getSessionDetail(sessionId);
    },
  },
  get_agent_comparison: {
    description: "Provider comparison: sessions, tokens, estimated cost, and tokens per session.",
    parameters: jsonSchema(comparisonArgs),
    output: {
      mode: "demo",
      generatedAt: "2026-12-12T00:00:00.000Z",
      windowDays: 7,
      rows: [],
    },
    execute: async (args, _context, { signal }) => {
      aborted(signal);
      return getAgentComparison(comparisonArgs.parse(args));
    },
  },
  get_budget_status: {
    description: "Daily token budget usage, percent, projection, and status.",
    parameters: jsonSchema(budgetArgs),
    output: {
      mode: "demo",
      generatedAt: "2026-12-12T00:00:00.000Z",
      used: 0,
      budget: null,
      percent: null,
      projected: 0,
      status: "unset",
    },
    execute: async (args, _context, { signal }) => {
      aborted(signal);
      return getBudgetStatus(budgetArgs.parse(args));
    },
  },
};