/**
 * Server-side fleet data layer.
 *
 * Live mode: reads the signed-in owner's rows from Supabase with the
 * service-role key (server only, never exposed to the browser), scoped by
 * FLEET_USER_ID. Demo mode: identical shapes from `demo-fleet.ts` whenever
 * the Supabase env vars are absent, so the app always runs.
 */
import { createClient } from "@supabase/supabase-js";

export type FleetMode = "live" | "demo";

export interface FleetAgent {
  id: string;
  provider: string;
  name: string;
  machineName: string | null;
  status: "running" | "idle" | "offline";
  model: string | null;
  sessions24h: number;
  tokens: number;
  lastSeenAt: string | null;
  lastActiveLabel: string;
}

export interface FleetSession {
  id: string;
  provider: string;
  providerSessionId: string;
  title: string;
  model: string | null;
  status: string;
  tokensIn: number;
  tokensOut: number;
  toolCalls: number;
  startedAt: string | null;
  lastActivityAt: string | null;
  startedLabel: string;
  cwd: string | null;
}

export interface UsageBucket {
  label: string;
  tokens: number;
}

export interface FleetSummary {
  agentsActive: number;
  sessions24h: number;
  tokensIn: number;
  tokensOut: number;
  topModel: string | null;
}

export interface FleetData {
  mode: FleetMode;
  generatedAt: string;
  summary: FleetSummary;
  agents: FleetAgent[];
  sessions: FleetSession[];
  buckets: UsageBucket[];
}

const PROVIDER_NAMES: Record<string, string> = {
  "claude-code": "Claude Code",
  opencode: "OpenCode",
  droid: "Droid",
  codex: "Codex",
};

export function relLabel(iso: string | null): string {
  if (!iso) return "unknown";
  const diff = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diff) || diff < 0) return "just now";
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "1 day ago" : `${days} days ago`;
}

interface SupabaseConfig {
  url: string;
  serviceKey: string;
  userId: string;
}

function supabaseConfig(): SupabaseConfig | null {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const userId = process.env.FLEET_USER_ID;
  if (!url || !serviceKey || !userId) return null;
  return { url, serviceKey, userId };
}

export function isLiveConfigured(): boolean {
  return supabaseConfig() !== null;
}

function summarize(
  agents: FleetAgent[],
  sessions: FleetSession[],
): FleetSummary {
  const since = Date.now() - 24 * 3600_000;
  const recent = sessions.filter(
    (s) => s.startedAt && new Date(s.startedAt).getTime() >= since,
  );
  const modelCounts = new Map<string, number>();
  for (const s of sessions) {
    if (s.model) modelCounts.set(s.model, (modelCounts.get(s.model) ?? 0) + s.tokensIn + s.tokensOut);
  }
  const topModel =
    [...modelCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return {
    agentsActive: agents.filter((a) => a.status !== "offline").length,
    sessions24h: recent.length,
    tokensIn: sessions.reduce((sum, s) => sum + s.tokensIn, 0),
    tokensOut: sessions.reduce((sum, s) => sum + s.tokensOut, 0),
    topModel,
  };
}

async function liveFleetData(cfg: SupabaseConfig): Promise<FleetData> {
  const supabase = createClient(cfg.url, cfg.serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const since24h = new Date(Date.now() - 24 * 3600_000).toISOString();

  const [{ data: agentRows, error: agentErr }, { data: sessionRows, error: sessionErr }] =
    await Promise.all([
      supabase
        .from("fleet_agents")
        .select("id, provider, machine_name, last_seen_at")
        .eq("user_id", cfg.userId)
        .order("last_seen_at", { ascending: false }),
      supabase
        .from("agent_sessions")
        .select(
          "id, provider, provider_session_id, title, model, status, tokens_in, tokens_out, tool_calls, started_at, last_activity_at, cwd, agent_id",
        )
        .eq("user_id", cfg.userId)
        .order("started_at", { ascending: false })
        .limit(200),
    ]);
  if (agentErr) throw new Error(`fleet_agents query failed: ${agentErr.message}`);
  if (sessionErr) throw new Error(`agent_sessions query failed: ${sessionErr.message}`);

  const sessions: FleetSession[] = (sessionRows ?? []).map((r) => ({
    id: r.id,
    provider: r.provider,
    providerSessionId: r.provider_session_id,
    title: r.title ?? `${r.provider} session`,
    model: r.model,
    status: r.status,
    tokensIn: Number(r.tokens_in ?? 0),
    tokensOut: Number(r.tokens_out ?? 0),
    toolCalls: Number(r.tool_calls ?? 0),
    startedAt: r.started_at,
    lastActivityAt: r.last_activity_at,
    startedLabel: relLabel(r.started_at),
    cwd: r.cwd,
  }));

  const agentById = new Map((agentRows ?? []).map((a) => [a.id, a]));
  const perAgent = new Map<string, { count: number; tokens: number; model: string | null }>();
  for (const s of sessions) {
    // Sessions carry agent_id in the raw rows; fall back to provider grouping.
    const key = s.provider;
    const cur = perAgent.get(key) ?? { count: 0, tokens: 0, model: s.model };
    if (s.startedAt && new Date(s.startedAt).toISOString() >= since24h) cur.count += 1;
    cur.tokens += s.tokensIn + s.tokensOut;
    if (!cur.model && s.model) cur.model = s.model;
    perAgent.set(key, cur);
  }

  const agents: FleetAgent[] = (agentRows ?? []).map((a) => {
    const agg = perAgent.get(a.provider) ?? { count: 0, tokens: 0, model: null };
    const lastSeen = a.last_seen_at as string | null;
    const status: FleetAgent["status"] = !lastSeen
      ? "offline"
      : Date.now() - new Date(lastSeen).getTime() < 15 * 60_000
        ? "running"
        : Date.now() - new Date(lastSeen).getTime() < 6 * 3600_000
          ? "idle"
          : "offline";
    return {
      id: a.id,
      provider: a.provider,
      name: PROVIDER_NAMES[a.provider] ?? a.provider,
      machineName: a.machine_name,
      status,
      model: agg.model,
      sessions24h: agg.count,
      tokens: agg.tokens,
      lastSeenAt: lastSeen,
      lastActiveLabel: relLabel(lastSeen),
    };
  });
  // Keep agentById referenced for future per-agent joins (avoid unused warnings in stricter lint).
  void agentById;

  const { data: bucketRows } = await supabase
    .from("usage_buckets")
    .select("bucket_start, tokens_in, tokens_out")
    .eq("user_id", cfg.userId)
    .gte("bucket_start", new Date(Date.now() - 24 * 3600_000).toISOString())
    .order("bucket_start", { ascending: true });
  const byHour = new Map<string, number>();
  for (const b of bucketRows ?? []) {
    const d = new Date(b.bucket_start as string);
    const label = `${String(d.getHours()).padStart(2, "0")}:00`;
    byHour.set(label, (byHour.get(label) ?? 0) + Number(b.tokens_in ?? 0) + Number(b.tokens_out ?? 0));
  }
  const buckets: UsageBucket[] = [...byHour.entries()].map(([label, tokens]) => ({ label, tokens }));

  return {
    mode: "live",
    generatedAt: new Date().toISOString(),
    summary: summarize(agents, sessions),
    agents,
    sessions,
    buckets,
  };
}

/** Fleet data for tools and the dashboard: live Supabase when configured, demo otherwise. */
export async function getFleetData(): Promise<FleetData> {
  const cfg = supabaseConfig();
  if (!cfg) {
    const { demoFleetData } = await import("./demo-fleet");
    return demoFleetData();
  }
  try {
    return await liveFleetData(cfg);
  } catch (error) {
    console.error("[fleet-data] live query failed, falling back to demo:", error);
    const { demoFleetData } = await import("./demo-fleet");
    return demoFleetData();
  }
}

export async function getFleetSummary() {
  const data = await getFleetData();
  return {
    mode: data.mode,
    generatedAt: data.generatedAt,
    ...data.summary,
    agents: data.agents.map((a) => ({
      name: a.name,
      provider: a.provider,
      status: a.status,
      model: a.model,
      sessions24h: a.sessions24h,
      tokens: a.tokens,
      lastActive: a.lastActiveLabel,
    })),
  };
}

export async function listSessions(opts: { provider?: string; limit?: number }) {
  const data = await getFleetData();
  const limit = Math.min(Math.max(opts.limit ?? 10, 1), 50);
  const sessions = data.sessions
    .filter((s) => !opts.provider || s.provider === opts.provider)
    .slice(0, limit)
    .map((s) => ({
      id: s.providerSessionId,
      title: s.title,
      provider: s.provider,
      model: s.model,
      status: s.status,
      tokensIn: s.tokensIn,
      tokensOut: s.tokensOut,
      toolCalls: s.toolCalls,
      started: s.startedLabel,
      cwd: s.cwd,
    }));
  return { mode: data.mode, count: sessions.length, sessions };
}

export async function getUsageSeries(hours?: number) {
  const data = await getFleetData();
  const n = Math.min(Math.max(hours ?? 24, 1), 168);
  return {
    mode: data.mode,
    buckets: data.buckets.slice(-n),
    totalTokens: data.buckets.slice(-n).reduce((s, b) => s + b.tokens, 0),
  };
}
