import { tool } from "@langchain/core/tools";
import { StateSchema } from "@langchain/langgraph";
import { ChatOpenAI } from "@langchain/openai";
import { generateSystemPrompt } from "@openuidev/lang-core";
import type { DashboardTools } from "@openuidev/server";
import { createAgent, createMiddleware } from "langchain";
import { z } from "zod";
import librarySpec from "./generated/spec.json";
import { requiredEnv } from "./lib/env";
import { DEFAULT_MODEL } from "./lib/models";
import { openui } from "./lib/openui";
import { getFleetSummary, getUsageSeries, listSessions } from "./lib/fleet-data";
import { dashboardContext, dashboards } from "./lib/dashboards";

// The generated spec carries the library and its prompt options; generateSystemPrompt takes them separately.
const { promptOptions, ...library } = librarySpec;

const getFleetSummaryTool = tool(async () => JSON.stringify(await getFleetSummary()), {
  name: "get_fleet_summary",
  description:
    "Fleet totals for the last 24 hours: active agents, sessions, token totals, top model, and per-agent aggregates. mode tells whether data is live (Supabase) or demo. Call this first for any fleet overview question; never invent numbers.",
  schema: z.object({}),
});

const listSessionsTool = tool(
  async ({ provider, limit }) => JSON.stringify(await listSessions({ provider, limit })),
  {
    name: "list_sessions",
    description:
      "Recent coding-agent sessions (title, provider, model, status, token totals, tool calls, started label, cwd). Filter by provider when the user names an agent.",
    schema: z.object({
      provider: z
        .string()
        .optional()
        .describe("Provider filter: claude-code, opencode, droid, or codex."),
      limit: z.number().int().min(1).max(50).optional().describe("Max sessions, default 10."),
    }),
  },
);

const getUsageSeriesTool = tool(
  async ({ hours }) => JSON.stringify(await getUsageSeries(hours)),
  {
    name: "get_usage_series",
    description:
      "Token usage per hour bucket for the last N hours (default 24), oldest first, plus the total. Use for usage-over-time charts.",
    schema: z.object({
      hours: z.number().int().min(1).max(168).optional().describe("Hours of buckets, default 24."),
    }),
  },
);

let dashboardToolsetPromise: Promise<DashboardTools> | null = null;
function dashboardToolset(): Promise<DashboardTools> {
  return (dashboardToolsetPromise ??= dashboards.tools(dashboardContext));
}

const createDashboardTool = tool(
  async ({ title, prompt }) => {
    const tools = await dashboardToolset();
    return tools.create_dashboard.execute({ title, prompt });
  },
  {
    name: "create_dashboard",
    description:
      "Create a live OpenUI dashboard for a fleet question. The prompt must name the data tools and layout; never include raw numbers.",
    schema: z.object({ title: z.string(), prompt: z.string() }),
  },
);

const editDashboardTool = tool(
  async ({ id, prompt }) => {
    const tools = await dashboardToolset();
    return tools.edit_dashboard.execute({ id, prompt });
  },
  {
    name: "edit_dashboard",
    description: "Edit an existing live OpenUI dashboard. Only change what the user asked for.",
    schema: z.object({ id: z.string(), prompt: z.string() }),
  },
);

const getDashboardTool = tool(
  async ({ id }) => {
    const tools = await dashboardToolset();
    return tools.get_dashboard.execute({ id });
  },
  {
    name: "get_dashboard",
    description: "Read a dashboard's title and OpenUI Lang content.",
    schema: z.object({ id: z.string() }),
  },
);

const CloudAgentState = new StateSchema({
  conversationId: z.string(),
  turnStart: z.number().int().nonnegative(),
  model: z.string().default(DEFAULT_MODEL),
});

function cloudModel(model: string) {
  return new ChatOpenAI({
    model,
    apiKey: requiredEnv("THESYS_API_KEY"),
    streaming: true,
    modelKwargs: { reasoning_effort: "low" },
    useResponsesApi: false,
    configuration: { baseURL: "https://api.thesys.dev/v1" },
  });
}

const selectedModel = createMiddleware({
  name: "OpenUICloudModel",
  stateSchema: CloudAgentState,
  wrapModelCall: async (request, handler) => {
    const { model } = request.state as unknown as { model: string };
    return handler({ ...request, model: cloudModel(model) });
  },
});

const persistTurn = createMiddleware({
  name: "OpenUICloudHistory",
  stateSchema: CloudAgentState,
  afterAgent: async (state) => {
    // Save the completed turn in one call: new user message, assistant messages,
    // tool calls, and tool results. Exclude all replayed history.
    await openui.langgraph.conversations.items.create(
      state.conversationId,
      state.messages.slice(state.turnStart),
    );
  },
});

/** LangGraph owns the tool loop; OpenUI Cloud provides Chat Completions. */
export const graph = createAgent({
  model: cloudModel(DEFAULT_MODEL),
  tools: [
    getFleetSummaryTool,
    listSessionsTool,
    getUsageSeriesTool,
    createDashboardTool,
    editDashboardTool,
    getDashboardTool,
  ],
  systemPrompt: generateSystemPrompt({ cloud: true, library, promptOptions }),
  stateSchema: CloudAgentState,
  middleware: [selectedModel, persistTurn],
});
