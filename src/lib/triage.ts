import { formatCompact, formatUsd } from "./format";
import {
  getFleetData,
  getFleetSettings,
  getTriageStates,
  getUsageBuckets,
  relLabel,
  type FleetSession,
  type FleetUsageBucket,
  type SessionRow,
} from "./fleet-data";
import { estimateCostUsd } from "./pricing";
import { buildTriage, median, type TriageItem } from "./triage-rules";

function localDayKey(iso: string): string {
  const date = new Date(iso);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

export function aggregateDailyUsage(buckets: FleetUsageBucket[], todayKey: string) {
  const providers = new Map<string, { provider: string; tokens: number; costUsd: number | null }>();
  for (const bucket of buckets) {
    if (localDayKey(bucket.bucketStart) !== todayKey) continue;
    const row = providers.get(bucket.provider) ?? { provider: bucket.provider, tokens: 0, costUsd: 0 };
    row.tokens += bucket.tokensIn + bucket.tokensOut;
    const cost = estimateCostUsd(bucket.model, bucket.tokensIn, bucket.tokensOut);
    row.costUsd = row.costUsd === null || cost === null ? null : row.costUsd + cost;
    providers.set(bucket.provider, row);
  }
  return [...providers.values()].sort((a, b) => b.tokens - a.tokens);
}

function toSessionRow(s: FleetSession): SessionRow {
  return {
    id: s.id,
    title: s.title,
    provider: s.provider,
    model: s.model,
    status: s.status,
    tokensIn: s.tokensIn,
    tokensOut: s.tokensOut,
    toolCalls: s.toolCalls,
    startedLabel: s.startedLabel,
    cwd: s.cwd,
    costUsd: estimateCostUsd(s.model, s.tokensIn, s.tokensOut),
  };
}

export async function getTriageContext() {
  const [fleet, usage, settings] = await Promise.all([
    getFleetData(),
    getUsageBuckets(8),
    getFleetSettings(),
  ]);
  const states = await getTriageStates(fleet.sessions.map((s) => s.id));
  const dayTotals = new Map<string, number>();
  const dayCosts = new Map<string, { cost: number; complete: boolean }>();
  for (const b of usage.buckets) {
    const day = localDayKey(b.bucketStart);
    dayTotals.set(day, (dayTotals.get(day) ?? 0) + b.tokensIn + b.tokensOut);
    const cost = estimateCostUsd(b.model, b.tokensIn, b.tokensOut);
    const current = dayCosts.get(day) ?? { cost: 0, complete: true };
    if (cost === null) current.complete = false;
    else current.cost += cost;
    dayCosts.set(day, current);
  }
  const todayKey = localDayKey(new Date().toISOString());
  const todayTokens = dayTotals.get(todayKey) ?? 0;
  const todayCost = dayCosts.get(todayKey);
  const todayCostUsd = todayCost?.complete ? todayCost.cost : null;
  const dailyUsage = aggregateDailyUsage(usage.buckets, todayKey);
  const previousDays = [...dayTotals.entries()]
    .filter(([day]) => day < todayKey)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-7)
    .map(([, tokens]) => tokens);
  return {
    fleet,
    usage,
    settings,
    states,
    todayTokens,
    todayCostUsd,
    dailyUsage,
    previousDaysMedian: median(previousDays),
    medianSessionTokens: median(
      fleet.sessions.slice(0, 50).map((s) => s.tokensIn + s.tokensOut),
    ),
  };
}

export async function getTriageQueue(
  opts: { includeReviewed?: boolean; sinceHours?: number } = {},
) {
  const ctx = await getTriageContext();
  const since = opts.sinceHours ? Date.now() - opts.sinceHours * 3600_000 : null;
  const sessions = since
    ? ctx.fleet.sessions.filter((s) => {
        const t = s.lastActivityAt ?? s.startedAt;
        return t && Date.parse(t) >= since;
      })
    : ctx.fleet.sessions;
  const result = buildTriage({
    now: Date.now(),
    sessions,
    agents: ctx.fleet.agents,
    todayTokens: ctx.todayTokens,
    previousDaysMedian: ctx.previousDaysMedian,
    medianSessionTokens: ctx.medianSessionTokens,
    states: ctx.states,
    settings: ctx.settings,
    includeReviewed: opts.includeReviewed,
  });
  const visibleItems = result.items.slice(0, 7);
  const visibleCounts: Record<"critical" | "high" | "medium" | "low" | "info", number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
  };
  for (const item of visibleItems) visibleCounts[item.severity]++;
  const attention = visibleCounts.critical + visibleCounts.high + visibleCounts.medium;
  const headline =
    attention === 0
      ? "You're all caught up"
      : attention === 1
        ? "1 thing needs you"
        : `${attention} things need you`;
  const sinceVisit = ctx.settings.previousVisitAt;
  const sinceSessions = sinceVisit
    ? ctx.fleet.sessions.filter(
        (s) => s.lastActivityAt && Date.parse(s.lastActivityAt) > Date.parse(sinceVisit),
      )
    : [];
  const sinceLastVisit = sinceVisit
    ? {
        since: sinceVisit,
        sessions: sinceSessions.length,
      }
    : null;
  const sessionById = new Map(ctx.fleet.sessions.map((s) => [s.id, s]));
  const enrich = (item: TriageItem): TriageItem => {
    const session = item.sessionId ? sessionById.get(item.sessionId) : undefined;
    if (!session) return item;
    return {
      ...item,
      costUsd: estimateCostUsd(session.model, session.tokensIn, session.tokensOut),
    };
  };
  return {
    mode: ctx.fleet.mode,
    generatedAt: ctx.fleet.generatedAt,
    headline,
    subhead:
      attention === 0
        ? "Nothing is on fire. Your fleet is humming."
        : `${result.counts.critical} critical · ${result.counts.high} high · ${result.counts.medium} to review · ${result.items.length} total`,
    stats: [
      { label: "Needs attention", value: String(attention) },
      { label: "Tokens today", value: formatCompact(ctx.todayTokens) },
      {
        label: "Sources seen in 6 h",
        value: String(ctx.fleet.agents.filter((a) => a.status !== "offline").length),
      },
      ...(ctx.todayCostUsd === null
        ? []
        : [{ label: "Est. spend", value: formatUsd(ctx.todayCostUsd) }]),
      {
        label: "Since last visit",
        value: sinceLastVisit ? `${sinceLastVisit.sessions} sessions with activity` : "—",
      },
    ],
    counts: visibleCounts,
    totalItems: result.items.length,
    items: visibleItems.map(enrich),
    pinned: result.pinned.map(enrich),
    sinceLastVisit,
    todayTokens: ctx.todayTokens,
    budget: ctx.settings.dailyTokenBudget,
  };
}

export async function getFleetOverview(opts: { windowHours?: number } = {}) {
  const windowHours = opts.windowHours ?? 24;
  const fleet = await getFleetData();
  const since = Date.now() - windowHours * 3600_000;
  const sessions = fleet.sessions.filter(
    (s) => s.startedAt && Date.parse(s.startedAt) >= since,
  );
  const tokensIn = sessions.reduce((sum, s) => sum + s.tokensIn, 0);
  const tokensOut = sessions.reduce((sum, s) => sum + s.tokensOut, 0);
  const costs = sessions.map((s) => estimateCostUsd(s.model, s.tokensIn, s.tokensOut));
  const estimatedCostUsd = costs.every((c): c is number => c !== null)
    ? costs.reduce((sum, c) => sum + c, 0)
    : null;
  const modelTokens = new Map<string, number>();
  for (const s of sessions) {
    if (!s.model) continue;
    modelTokens.set(s.model, (modelTokens.get(s.model) ?? 0) + s.tokensIn + s.tokensOut);
  }
  const topModel = [...modelTokens.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const summary = {
    agentsActive: fleet.agents.filter((a) => a.status !== "offline").length,
    sessions: sessions.length,
    tokensIn,
    tokensOut,
    estimatedCostUsd,
    topModel,
  };
  return {
    mode: fleet.mode,
    generatedAt: fleet.generatedAt,
    windowHours,
    summary,
    stats: [
      { label: "Sources seen in 6 h", value: String(summary.agentsActive) },
      { label: "Sessions", value: String(summary.sessions) },
      { label: "Tokens in", value: formatCompact(tokensIn) },
      { label: "Tokens out", value: formatCompact(tokensOut) },
      { label: "Est. cost", value: formatUsd(estimatedCostUsd) },
    ],
    agents: fleet.agents,
    sessions: sessions.slice(0, 50).map(toSessionRow),
  };
}

export async function getAgentBreakdown(opts: { windowHours?: number } = {}) {
  const windowHours = opts.windowHours ?? 24;
  const fleet = await getFleetData();
  const since = Date.now() - windowHours * 3600_000;
  const agents = fleet.agents.map((a) => {
    const sessions = fleet.sessions.filter(
      (s) => (fleet.mode === "demo" ? s.provider === a.provider : s.agentId === a.id) && s.startedAt && Date.parse(s.startedAt) >= since,
    );
    const tokens = sessions.reduce((sum, s) => sum + s.tokensIn + s.tokensOut, 0);
    const costs = sessions.map((s) => estimateCostUsd(s.model, s.tokensIn, s.tokensOut));
    const costUsd = costs.every((c): c is number => c !== null)
      ? costs.reduce((sum, c) => sum + c, 0)
      : null;
    return {
      name: a.name,
      provider: a.provider,
      status: a.status,
      model: a.model,
      sessions24h: sessions.length,
      tokens,
      costUsd,
      lastActive: a.lastActiveLabel,
      machineName: a.machineName,
    };
  });
  return { mode: fleet.mode, generatedAt: fleet.generatedAt, windowHours, agents };
}

export async function getSpendSeries(
  opts: { windowDays?: number; groupBy?: "day" | "provider" } = {},
) {
  const windowDays = Math.min(Math.max(opts.windowDays ?? 7, 1), 30);
  const groupBy = opts.groupBy ?? "day";
  const { mode, buckets } = await getUsageBuckets(windowDays);
  const groups = new Map<
    string,
    { label: string; tokens: number; cost: number; complete: boolean; provider?: string }
  >();
  for (const b of buckets) {
    const day = localDayKey(b.bucketStart);
    const key = groupBy === "provider" ? b.provider : day;
    const label = groupBy === "provider" ? b.provider : day.slice(5);
    const current = groups.get(key) ?? {
      label,
      tokens: 0,
      cost: 0,
      complete: true,
      provider: groupBy === "provider" ? b.provider : undefined,
    };
    const cost = estimateCostUsd(b.model, b.tokensIn, b.tokensOut);
    current.tokens += b.tokensIn + b.tokensOut;
    if (cost === null) current.complete = false;
    else current.cost += cost;
    groups.set(key, current);
  }
  const series = [...groups.values()]
    .sort((a, b) => a.label.localeCompare(b.label))
    .map((g) => ({
      label: g.label,
      tokens: g.tokens,
      costUsd: g.complete ? g.cost : null,
      ...(g.provider ? { provider: g.provider } : {}),
    }));
  return { mode, generatedAt: new Date().toISOString(), windowDays, groupBy, series };
}

export async function getSessionTable(
  opts: {
    provider?: string;
    status?: string;
    search?: string;
    sort?: "started" | "tokens" | "tools";
    limit?: number;
  } = {},
) {
  const fleet = await getFleetData();
  const states = await getTriageStates(fleet.sessions.map((s) => s.id));
  let rows = fleet.sessions.map((s) => ({ ...toSessionRow(s), triage: states[s.id] ?? null }));
  if (opts.provider) rows = rows.filter((r) => r.provider === opts.provider);
  if (opts.status) rows = rows.filter((r) => r.status === opts.status);
  if (opts.search) {
    const q = opts.search.toLowerCase();
    rows = rows.filter(
      (r) => r.title.toLowerCase().includes(q) || (r.cwd ?? "").toLowerCase().includes(q),
    );
  }
  if (opts.sort === "tokens") {
    rows.sort(
      (a, b) => b.tokensIn + b.tokensOut - (a.tokensIn + a.tokensOut),
    );
  } else if (opts.sort === "tools") {
    rows.sort((a, b) => b.toolCalls - a.toolCalls);
  }
  const limit = Math.min(Math.max(opts.limit ?? 25, 1), 100);
  return {
    mode: fleet.mode,
    generatedAt: fleet.generatedAt,
    count: rows.length,
    rows: rows.slice(0, limit),
  };
}

export async function getSessionDetail(sessionId: string) {
  const fleet = await getFleetData();
  const session = fleet.sessions.find(
    (s) => s.id === sessionId || s.providerSessionId === sessionId,
  );
  if (!session) return { mode: fleet.mode, found: false as const };
  const states = await getTriageStates([session.id]);
  const timeline = [
    session.startedAt ? { label: "Started", at: session.startedAt } : null,
    session.lastActivityAt ? { label: "Last activity", at: session.lastActivityAt } : null,
    session.endedAt ? { label: "Ended", at: session.endedAt } : null,
  ].filter((event): event is { label: string; at: string } => event !== null);
  return {
    mode: fleet.mode,
    found: true as const,
    session: {
      id: session.id,
      title: session.title,
      provider: session.provider,
      model: session.model,
      status: session.status,
      tokensIn: session.tokensIn,
      tokensOut: session.tokensOut,
      cacheTokens: session.cacheTokens,
      toolCalls: session.toolCalls,
      messageCount: session.messageCount,
      startedLabel: session.startedLabel,
      lastActivityLabel: relLabel(session.lastActivityAt),
      cwd: session.cwd,
      costUsd: estimateCostUsd(session.model, session.tokensIn, session.tokensOut),
      triage: states[session.id] ?? null,
      timeline,
    },
  };
}

export async function getAgentComparison(opts: { windowDays?: number } = {}) {
  const windowDays = Math.min(Math.max(opts.windowDays ?? 7, 1), 30);
  const fleet = await getFleetData();
  const since = Date.now() - windowDays * 86_400_000;
  const groups = new Map<string, FleetSession[]>();
  for (const s of fleet.sessions) {
    if (!s.startedAt || Date.parse(s.startedAt) < since) continue;
    groups.set(s.provider, [...(groups.get(s.provider) ?? []), s]);
  }
  const rows = [...groups.entries()]
    .map(([provider, sessions]) => {
      const tokens = sessions.reduce((sum, s) => sum + s.tokensIn + s.tokensOut, 0);
      const costs = sessions.map((s) => estimateCostUsd(s.model, s.tokensIn, s.tokensOut));
      const costUsd = costs.every((c): c is number => c !== null)
        ? costs.reduce((sum, c) => sum + c, 0)
        : null;
      return {
        label: provider,
        sessions: sessions.length,
        tokens,
        costUsd,
        tokensPerSession: Math.round(tokens / sessions.length),
      };
    })
    .sort((a, b) => b.tokens - a.tokens);
  return { mode: fleet.mode, generatedAt: fleet.generatedAt, windowDays, rows };
}

export async function getBudgetStatus(_opts: { windowDays?: number } = {}) {
  void _opts;
  const ctx = await getTriageContext();
  const budget = ctx.settings.dailyTokenBudget;
  const used = ctx.todayTokens;
  const percent = budget ? Math.round((used / budget) * 100) : null;
  const now = new Date();
  const hoursElapsed = now.getHours() + now.getMinutes() / 60;
  const projected = hoursElapsed > 0 ? Math.round((used / hoursElapsed) * 24) : used;
  return {
    mode: ctx.fleet.mode,
    generatedAt: ctx.fleet.generatedAt,
    used,
    budget,
    percent,
    projected,
    status:
      budget === null
        ? "unset"
        : percent! >= 100
          ? "exceeded"
          : percent! >= 80
            ? "warning"
            : "ok",
  };
}
