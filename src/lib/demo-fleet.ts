/**
 * Demo fleet dataset: shaped exactly like live Supabase rows so the cockpit,
 * the chat tools, and the collector all speak one vocabulary. Used whenever
 * Supabase env vars are absent, and for the public demo deployment.
 * All titles/cwds here are fictional sample data.
 */
import type {
  FleetAgent,
  FleetData,
  FleetSession,
  FleetUsageBucket,
  UsageBucket,
} from "./fleet-data";

const HOUR = 3600_000;
const MIN = 60_000;

const seedTime = Date.now();
function iso(msAgo: number): string {
  return new Date(seedTime - msAgo).toISOString();
}

const AGENTS: FleetAgent[] = [
  {
    id: "demo-agent-claude",
    provider: "claude-code",
    name: "Claude Code",
    machineName: "demo-workstation",
    status: "idle",
    model: "claude-sonnet-5-5",
    sessions24h: 6,
    tokens: 412_800,
    lastSeenAt: iso(4 * MIN),
    lastActiveLabel: "4 min ago",
  },
  {
    id: "demo-agent-droid",
    provider: "droid",
    name: "Droid",
    machineName: "demo-workstation",
    status: "running",
    model: "claude-haiku-5-5",
    sessions24h: 3,
    tokens: 96_400,
    lastSeenAt: iso(1 * MIN),
    lastActiveLabel: "just now",
  },
  {
    id: "demo-agent-opencode",
    provider: "opencode",
    name: "OpenCode",
    machineName: "demo-workstation",
    status: "idle",
    model: "muse-spark-1.3",
    sessions24h: 5,
    tokens: 268_900,
    lastSeenAt: iso(38 * MIN),
    lastActiveLabel: "38 min ago",
  },
  {
    id: "demo-agent-codex",
    provider: "codex",
    name: "Codex",
    machineName: "demo-laptop",
    status: "offline",
    model: "gpt-5.3-codex",
    sessions24h: 2,
    tokens: 71_200,
    lastSeenAt: iso(9 * 60 * MIN),
    lastActiveLabel: "9 h ago",
  },
];

const SESSION_SEEDS = [
  {
    id: "demo-s1",
    provider: "droid",
    providerSessionId: "demo-droid-1",
    title: "Fix flaky checkout test",
    model: "claude-haiku-5-5",
    status: "running",
    tokensIn: 18400,
    tokensOut: 6200,
    toolCalls: 23,
    startedAt: iso(52 * MIN),
    lastActivityAt: iso(1 * MIN),
    startedLabel: "52 min ago",
    cwd: "~/projects/web-app",
  },
  {
    id: "demo-s2",
    provider: "claude-code",
    providerSessionId: "demo-claude-1",
    title: "Migrate API handlers to Fastify",
    model: "claude-sonnet-5-5",
    status: "idle",
    tokensIn: 96400,
    tokensOut: 31100,
    toolCalls: 87,
    startedAt: iso(3 * HOUR),
    lastActivityAt: iso(4 * MIN),
    startedLabel: "3 h ago",
    cwd: "~/projects/api-server",
  },
  {
    id: "demo-s3",
    provider: "opencode",
    providerSessionId: "demo-oc-1",
    title: "Design the pricing page hero",
    model: "muse-spark-1.3",
    status: "ended",
    tokensIn: 54300,
    tokensOut: 11800,
    toolCalls: 41,
    startedAt: iso(5 * HOUR),
    lastActivityAt: iso(4 * HOUR),
    startedLabel: "5 h ago",
    cwd: "~/projects/marketing-site",
  },
  {
    id: "demo-s4",
    provider: "claude-code",
    providerSessionId: "demo-claude-2",
    title: "Investigate slow dashboard query",
    model: "claude-sonnet-5-5",
    status: "ended",
    tokensIn: 128700,
    tokensOut: 40200,
    toolCalls: 63,
    startedAt: iso(8 * HOUR),
    lastActivityAt: iso(7 * HOUR),
    startedLabel: "8 h ago",
    cwd: "~/projects/api-server",
  },
  {
    id: "demo-s5",
    provider: "codex",
    providerSessionId: "demo-codex-1",
    title: "Add CSV export to reports",
    model: "gpt-5.3-codex",
    status: "ended",
    tokensIn: 38900,
    tokensOut: 9100,
    toolCalls: 34,
    startedAt: iso(11 * HOUR),
    lastActivityAt: iso(9 * HOUR),
    startedLabel: "11 h ago",
    cwd: "~/projects/analytics",
  },
  {
    id: "demo-s6",
    provider: "opencode",
    providerSessionId: "demo-oc-2",
    title: "Refactor auth middleware",
    model: "muse-spark-1.3",
    status: "ended",
    tokensIn: 75200,
    tokensOut: 19600,
    toolCalls: 58,
    startedAt: iso(20 * HOUR),
    lastActivityAt: iso(18 * HOUR),
    startedLabel: "20 h ago",
    cwd: "~/projects/web-app",
  },
];

const SESSIONS: FleetSession[] = SESSION_SEEDS.map((s) => ({
  ...s,
  cacheTokens: Math.round(s.tokensIn * 0.2),
  messageCount: s.toolCalls * 2,
  endedAt: s.status === "ended" ? s.lastActivityAt : null,
  sourcePath: null,
  agentId: AGENTS.find((a) => a.provider === s.provider)?.id ?? null,
}));

export function demoUsageBuckets(days: number): FleetUsageBucket[] {
  const multipliers = [0.55, 0.7, 0.9, 0.75, 1.1, 1.35, 1.0, 0.95];
  const out: FleetUsageBucket[] = [];
  for (let d = days - 1; d >= 0; d--) {
    const at = new Date(Date.now() - d * 86_400_000);
    at.setHours(12, 0, 0, 0);
    const base = 1_200_000 * (multipliers[d % multipliers.length] ?? 1);
    out.push({
      bucketStart: at.toISOString(),
      provider: "claude-code",
      model: "claude-sonnet-5-5",
      tokensIn: Math.round(base * 0.8),
      tokensOut: Math.round(base * 0.2),
    });
  }
  return out;
}

function demoBuckets(): UsageBucket[] {
  // A believable workday curve: quiet overnight, ramp at 9am, dip at lunch.
  const pattern = [
    900, 700, 500, 400, 350, 500, 900, 2400, 6200, 9800, 12400, 15800, 14200, 16900, 11300, 12800,
    9200, 6800, 4400, 2600, 1800, 1200, 1000, 800,
  ];
  const now = new Date();
  const hourStart = new Date(now);
  hourStart.setMinutes(0, 0, 0);
  return pattern
    .map((tokens, i) => {
      const at = new Date(hourStart.getTime() - (23 - i) * HOUR);
      return {
        label: `${String(at.getHours()).padStart(2, "0")}:00`,
        tokens,
      };
    })
    .reverse()
    .map((b, i, arr) => ({
      // pattern index 0 is 23 hours ago; map back so labels run old -> new
      ...b,
      label: arr[arr.length - 1 - i]?.label ?? b.label,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function demoFleetData(): FleetData {
  // Keep example activity relative to this visit, even on a long-running server.
  const now = Date.now();
  const shift = (iso: string | null) =>
    iso ? new Date(Date.parse(iso) + now - seedTime).toISOString() : null;
  const sessions = SESSIONS.map(s => ({
    ...s, startedAt: shift(s.startedAt), lastActivityAt: shift(s.lastActivityAt),
    endedAt: shift(s.endedAt),
  }));
  const tokensIn = SESSIONS.reduce((s, x) => s + x.tokensIn, 0);
  const tokensOut = SESSIONS.reduce((s, x) => s + x.tokensOut, 0);
  return {
    mode: "demo",
    generatedAt: new Date().toISOString(),
    summary: {
      agentsActive: AGENTS.filter((a) => a.status !== "offline").length,
      sessions24h: sessions.filter(
        (s) => s.startedAt && Date.now() - new Date(s.startedAt).getTime() < 24 * HOUR,
      ).length,
      tokensIn,
      tokensOut,
      topModel: "claude-sonnet-5-5",
    },
    agents: AGENTS.map(a => ({ ...a, lastSeenAt: shift(a.lastSeenAt) })),
    sessions,
    buckets: demoBuckets(),
  };
}
