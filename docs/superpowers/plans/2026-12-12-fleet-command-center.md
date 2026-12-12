# Fleet Command Center Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn Agent Fleet Cockpit into a production-grade OpenUI Command Center whose home screen answers “What needs me today?”, renders every board as a live OpenUI dashboard, and lets chat create/edit those boards.

**Architecture:** Next.js App Router with a server-only Supabase data layer, a pure triage-rules engine, OpenUI live dashboards (`defineDashboard` + `/api/interpreter` + `LiveArtifactRenderer`), and a three-pane command center (Views rail, canvas, command chat). Chat remains available as a full route and as the command panel.

**Tech Stack:** Next.js 16.5.1, React 19.2.3, TypeScript 5, `@openuidev/server` 0.9.0, `@openuidev/react-ui` 0.20.3, `@openuidev/react-lang` 1.3.0, `@openuidev/lang-core` 1.3.0, `@openuidev/intelligent-ui-library` 0.0.6, LangGraph/LangChain, Supabase, Zod 4, `node:test` via `tsx`.

## Global Constraints

- Package manager is npm; commit `package-lock.json` with any dependency change.
- Read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js code (App Router, Server Actions, Route Handlers).
- `THESYS_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are server-only. Never log, print, or expose them.
- The dashboard library spec (`src/generated/spec.json`) and the library passed to `LiveArtifactRenderer` must be the same `src/lib/library.tsx`.
- Every fleet data tool returns `{ mode, generatedAt, ... }` so boards can show Live/Demo badges.
- Every Supabase query is scoped by `FLEET_USER_ID`; RLS policies use `to authenticated` and `(select auth.uid()) = user_id`.
- Server Actions must call `assertSameOrigin()` before mutating.
- TDD for pure logic: write the failing test first, run it, implement, run it again, commit.
- Use `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build` as the final gate.

---

### Task 1: Test tooling, schema migration, and shared types

**Files:**
- Modify: `package.json`
- Create: `supabase/migrations/<CLI-generated>_fleet_command_center.sql`
- Modify: `supabase/schema.sql`
- Modify: `src/lib/fleet-data.ts:11-62`
- Modify: `src/lib/demo-fleet.ts:1-10`
- Test: `src/lib/fleet-data.test.ts`

**Interfaces:**
- Produces: `FleetSession` with `cacheTokens`, `messageCount`, `endedAt`, `sourcePath`, `agentId`; `FleetUsageBucket`, `TriageState`, `FleetSettings`, `SessionRow`, `SpendPoint`, `AgentPulseData`, `ComparisonRow`.

- [ ] **Step 1: Install the test runner**

Run:
```bash
npm install --save-dev tsx
```

Add to `package.json` scripts:
```json
"test": "tsx --test src/lib/*.test.ts",
"seed:dashboard": "tsx --env-file=.env scripts/seed-dashboard.ts"
```

- [ ] **Step 2: Create the migration with the Supabase CLI**

Run:
```bash
npx supabase migration new fleet_command_center
```

Put this SQL in the generated file (use the exact filename the CLI prints):

```sql
create table if not exists public.fleet_triage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references public.agent_sessions(id) on delete cascade,
  reviewed_at timestamptz,
  snoozed_until timestamptz,
  pinned boolean not null default false,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, session_id)
);

alter table public.fleet_triage enable row level security;
drop policy if exists "own triage" on public.fleet_triage;
create policy "own triage" on public.fleet_triage
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create index if not exists fleet_triage_user_state_idx
  on public.fleet_triage (user_id, reviewed_at, snoozed_until);

create table if not exists public.fleet_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  daily_token_budget bigint,
  session_token_threshold bigint not null default 1000000,
  quiet_minutes int not null default 10,
  default_dashboard_id text,
  last_visit_at timestamptz,
  previous_visit_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.fleet_settings enable row level security;
drop policy if exists "own settings" on public.fleet_settings;
create policy "own settings" on public.fleet_settings
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create index if not exists agent_sessions_user_activity_idx
  on public.agent_sessions (user_id, last_activity_at desc);
```

Append the same SQL to the end of `supabase/schema.sql` so fresh setups match.

- [ ] **Step 3: Apply and verify the migration**

Apply the migration SQL to the Supabase project with `execute_sql` (or `psql`). Then run:

```sql
select table_name from information_schema.tables
where table_schema = 'public' and table_name in ('fleet_triage', 'fleet_settings')
order by table_name;
```

Expected: two rows, `fleet_settings` and `fleet_triage`.

- [ ] **Step 4: Write the failing shared-type test**

Create `src/lib/fleet-data.test.ts`:

```ts
import test from "node:test";
import assert from "node:assert/strict";
import type { FleetSession, FleetSettings } from "./fleet-data";

test("FleetSession carries triage fields", () => {
  const session: FleetSession = {
    id: "s1",
    provider: "claude-code",
    providerSessionId: "p1",
    title: "Test",
    model: "claude-sonnet-5-5",
    status: "idle",
    tokensIn: 100,
    tokensOut: 50,
    toolCalls: 2,
    startedAt: new Date().toISOString(),
    lastActivityAt: new Date().toISOString(),
    startedLabel: "just now",
    cwd: "~/project",
    cacheTokens: 10,
    messageCount: 4,
    endedAt: null,
    sourcePath: null,
    agentId: "a1",
  };
  assert.equal(session.cacheTokens, 10);
});

test("FleetSettings has defaults shape", () => {
  const settings: FleetSettings = {
    dailyTokenBudget: null,
    sessionTokenThreshold: 1_000_000,
    quietMinutes: 10,
    defaultDashboardId: null,
    lastVisitAt: null,
    previousVisitAt: null,
  };
  assert.equal(settings.quietMinutes, 10);
});
```

Run:
```bash
npm test
```

Expected: FAIL because `FleetSession` and `FleetSettings` do not exist yet.

- [ ] **Step 5: Extend `src/lib/fleet-data.ts` types**

Add after `export type FleetMode = "live" | "demo";`:

```ts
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
  cacheTokens: number;
  messageCount: number;
  endedAt: string | null;
  sourcePath: string | null;
  agentId: string | null;
}

export interface FleetUsageBucket {
  bucketStart: string;
  provider: string;
  model: string | null;
  tokensIn: number;
  tokensOut: number;
}

export interface TriageState {
  sessionId: string;
  reviewedAt: string | null;
  snoozedUntil: string | null;
  pinned: boolean;
  note: string | null;
}

export interface FleetSettings {
  dailyTokenBudget: number | null;
  sessionTokenThreshold: number;
  quietMinutes: number;
  defaultDashboardId: string | null;
  lastVisitAt: string | null;
  previousVisitAt: string | null;
}

export interface SessionRow {
  id: string;
  title: string;
  provider: string;
  model: string | null;
  status: string;
  tokensIn: number;
  tokensOut: number;
  toolCalls: number;
  startedLabel: string;
  cwd: string | null;
  costUsd: number | null;
}

export interface SpendPoint {
  label: string;
  tokens: number;
  costUsd: number | null;
  provider?: string;
}

export interface AgentPulseData {
  name: string;
  provider: string;
  status: "running" | "idle" | "offline";
  model: string | null;
  sessions24h: number;
  tokens: number;
  costUsd: number | null;
  lastActive: string;
  machineName: string | null;
}

export interface ComparisonRow {
  label: string;
  sessions: number;
  tokens: number;
  costUsd: number | null;
  tokensPerSession: number;
}
```

Delete the old `FleetSession` interface. Change `interface SupabaseConfig` to `export interface SupabaseConfig`. Export `supabaseConfig` by changing `function supabaseConfig()` to `export function supabaseConfig()`.

In `liveFleetData`, extend the session select:

```ts
"id, provider, provider_session_id, title, model, status, tokens_in, tokens_out, tool_calls, started_at, last_activity_at, cwd, agent_id, cache_tokens, message_count, ended_at, source_path",
```

Extend the mapping:

```ts
cacheTokens: Number(r.cache_tokens ?? 0),
messageCount: Number(r.message_count ?? 0),
endedAt: r.ended_at,
sourcePath: r.source_path,
agentId: r.agent_id,
```

- [ ] **Step 6: Add usage/settings/triage reads to `fleet-data.ts`**

Add below `getFleetSummary`:

```ts
export async function getUsageBuckets(days = 7): Promise<{ mode: FleetMode; buckets: FleetUsageBucket[] }> {
  const cfg = supabaseConfig();
  if (!cfg) {
    const { demoUsageBuckets } = await import("./demo-fleet");
    return { mode: "demo", buckets: demoUsageBuckets(days) };
  }
  const supabase = createClient(cfg.url, cfg.serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const { data, error } = await supabase
    .from("usage_buckets")
    .select("bucket_start, provider, model, tokens_in, tokens_out")
    .eq("user_id", cfg.userId)
    .gte("bucket_start", since)
    .order("bucket_start", { ascending: true });
  if (error) throw new Error(`usage_buckets query failed: ${error.message}`);
  return {
    mode: "live",
    buckets: (data ?? []).map((r) => ({
      bucketStart: r.bucket_start as string,
      provider: r.provider as string,
      model: r.model as string | null,
      tokensIn: Number(r.tokens_in ?? 0),
      tokensOut: Number(r.tokens_out ?? 0),
    })),
  };
}

export async function getTriageStates(sessionIds: string[]): Promise<Record<string, TriageState>> {
  const cfg = supabaseConfig();
  if (!cfg || sessionIds.length === 0) return {};
  const supabase = createClient(cfg.url, cfg.serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase
    .from("fleet_triage")
    .select("session_id, reviewed_at, snoozed_until, pinned, note")
    .eq("user_id", cfg.userId)
    .in("session_id", sessionIds);
  if (error) throw new Error(`fleet_triage query failed: ${error.message}`);
  return Object.fromEntries(
    (data ?? []).map((r) => [
      r.session_id as string,
      {
        sessionId: r.session_id as string,
        reviewedAt: r.reviewed_at as string | null,
        snoozedUntil: r.snoozed_until as string | null,
        pinned: Boolean(r.pinned),
        note: r.note as string | null,
      },
    ]),
  );
}

const DEFAULT_SETTINGS: FleetSettings = {
  dailyTokenBudget: null,
  sessionTokenThreshold: 1_000_000,
  quietMinutes: 10,
  defaultDashboardId: process.env.DEMO_DASHBOARD_ID ?? null,
  lastVisitAt: null,
  previousVisitAt: null,
};

export async function getFleetSettings(): Promise<FleetSettings> {
  const cfg = supabaseConfig();
  if (!cfg) return DEFAULT_SETTINGS;
  const supabase = createClient(cfg.url, cfg.serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase
    .from("fleet_settings")
    .select("daily_token_budget, session_token_threshold, quiet_minutes, default_dashboard_id, last_visit_at, previous_visit_at")
    .eq("user_id", cfg.userId)
    .maybeSingle();
  if (error) throw new Error(`fleet_settings query failed: ${error.message}`);
  if (!data) return DEFAULT_SETTINGS;
  return {
    dailyTokenBudget: data.daily_token_budget === null ? null : Number(data.daily_token_budget),
    sessionTokenThreshold: Number(data.session_token_threshold),
    quietMinutes: Number(data.quiet_minutes),
    defaultDashboardId: data.default_dashboard_id as string | null,
    lastVisitAt: data.last_visit_at as string | null,
    previousVisitAt: data.previous_visit_at as string | null,
  };
}
```

Also make `supabaseConfig` return `null` when `process.env.FLEET_DEMO_MODE === "1"`:

```ts
function supabaseConfig(): SupabaseConfig | null {
  if (process.env.FLEET_DEMO_MODE === "1") return null;
  // existing body
}
```

- [ ] **Step 7: Update demo data**

In `src/lib/demo-fleet.ts`, change the imports:

```ts
import type {
  FleetAgent,
  FleetData,
  FleetSession,
  FleetUsageBucket,
  UsageBucket,
} from "./fleet-data";
```

Change `const SESSIONS: FleetSession[] = [` to `const SESSION_SEEDS = [` and close it with `];`. Then add:

```ts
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
```

- [ ] **Step 8: Improve collector status granularity**

In `collector/collect.mjs`, replace `statusFor`:

```js
const statusFor = (lastActivityMs) => {
  const age = Date.now() - lastActivityMs;
  if (age < 2 * 60000) return "running";
  if (age < 30 * 60000) return "idle";
  return "ended";
};
```

The existing `ended_at` expressions already use `statusFor`, so they now populate consistently.

Run:
```bash
node collector/collect.mjs --dry-run
```

Expected: JSON with `dryRun: true` and provider totals.

- [ ] **Step 9: Run tests and typecheck**

Run:
```bash
npm test
npm run typecheck
```

Expected: PASS.

- [ ] **Step 10: Commit**

```bash
git add package.json package-lock.json supabase/migrations supabase/schema.sql src/lib/fleet-data.ts src/lib/demo-fleet.ts src/lib/fleet-data.test.ts collector/collect.mjs
git commit -m "feat: add fleet triage schema and extended data types" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"

---

### Task 2: Formatting and pricing utilities

**Files:**
- Create: `src/lib/format.ts`
- Create: `src/lib/pricing.ts`
- Test: `src/lib/format.test.ts`
- Test: `src/lib/pricing.test.ts`

**Interfaces:**
- Produces: `formatCompact(n)`, `formatUsd(n)`, `formatRelative(iso)`, `estimateCostUsd(model, tokensIn, tokensOut)`.

- [ ] **Step 1: Write failing tests**

Create `src/lib/format.test.ts`:

```ts
import test from "node:test";
import assert from "node:assert/strict";
import { formatCompact, formatUsd } from "./format";

test("formatCompact scales thousands and millions", () => {
  assert.equal(formatCompact(999), "999");
  assert.equal(formatCompact(1_500), "1.5k");
  assert.equal(formatCompact(2_500_000), "2.5M");
  assert.equal(formatCompact(null), "—");
});

test("formatUsd formats estimates", () => {
  assert.equal(formatUsd(0), "$0.00");
  assert.equal(formatUsd(12.5), "$12.50");
  assert.equal(formatUsd(null), "—");
});
```

Create `src/lib/pricing.test.ts`:

```ts
import test from "node:test";
import assert from "node:assert/strict";
import { estimateCostUsd } from "./pricing";

test("known models are priced", () => {
  const cost = estimateCostUsd("claude-sonnet-5-5", 1_000_000, 1_000_000);
  assert.equal(cost, 18);
});

test("unknown models return null", () => {
  assert.equal(estimateCostUsd("unknown-model", 1000, 1000), null);
  assert.equal(estimateCostUsd(null, 1000, 1000), null);
});
```

Run:
```bash
npm test
```

Expected: FAIL because the modules do not exist.

- [ ] **Step 2: Implement `src/lib/format.ts`**

```ts
export function formatCompact(n?: number | null): string {
  if (n === undefined || n === null || !Number.isFinite(n)) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(Math.round(n));
}

export function formatUsd(n?: number | null): string {
  if (n === undefined || n === null || !Number.isFinite(n)) return "—";
  return `$${n.toFixed(2)}`;
}

export function formatRelative(iso?: string | null): string {
  if (!iso) return "unknown";
  const diff = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diff) || diff < 0) return "just now";
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} d ago`;
}
```

- [ ] **Step 3: Implement `src/lib/pricing.ts`**

```ts
export interface ModelPrice {
  inputPerMTok: number;
  outputPerMTok: number;
}

// USD per million tokens. Unknown models deliberately return null rather than
// inventing a price.
export const MODEL_PRICES: Record<string, ModelPrice> = {
  "claude-opus-5-5": { inputPerMTok: 5, outputPerMTok: 25 },
  "claude-sonnet-5-5": { inputPerMTok: 3, outputPerMTok: 15 },
  "claude-haiku-5-5": { inputPerMTok: 1, outputPerMTok: 5 },
  "claude-opus-5": { inputPerMTok: 5, outputPerMTok: 25 },
  "claude-sonnet-5": { inputPerMTok: 3, outputPerMTok: 15 },
  "gpt-5.3-codex": { inputPerMTok: 1.25, outputPerMTok: 10 },
  "gpt-5.2": { inputPerMTok: 1.25, outputPerMTok: 10 },
};

export function estimateCostUsd(
  model: string | null | undefined,
  tokensIn: number,
  tokensOut: number,
): number | null {
  if (!model) return null;
  const price = MODEL_PRICES[model];
  if (!price) return null;
  return (tokensIn / 1_000_000) * price.inputPerMTok + (tokensOut / 1_000_000) * price.outputPerMTok;
}
```

- [ ] **Step 4: Run tests**

```bash
npm test
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/format.ts src/lib/pricing.ts src/lib/format.test.ts src/lib/pricing.test.ts
git commit -m "feat: add formatting and model pricing utilities" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 3: Triage rules engine (TDD)

**Files:**
- Create: `src/lib/triage-rules.ts`
- Test: `src/lib/triage-rules.test.ts`

**Interfaces:**
- Consumes: `FleetAgent`, `FleetSession`, `FleetSettings`, `TriageState` from `fleet-data.ts`.
- Produces: `Severity`, `TriageReason`, `TriageItem`, `TriageResult`, `TriageInput`, `median(values)`, `buildTriage(input)`.

- [ ] **Step 1: Write the failing tests**

Create `src/lib/triage-rules.test.ts`:

```ts
import test from "node:test";
import assert from "node:assert/strict";
import type { FleetAgent, FleetSession } from "./fleet-data";
import { buildTriage, median, type TriageInput } from "./triage-rules";

const now = Date.parse("2026-12-12T12:00:00Z");
const iso = (minsAgo: number) => new Date(now - minsAgo * 60_000).toISOString();

function session(overrides: Partial<FleetSession> = {}): FleetSession {
  return {
    id: "s1",
    provider: "claude-code",
    providerSessionId: "p1",
    title: "Test session",
    model: "claude-sonnet-5-5",
    status: "ended",
    tokensIn: 1_000,
    tokensOut: 500,
    toolCalls: 1,
    startedAt: iso(120),
    lastActivityAt: iso(60),
    startedLabel: "2 h ago",
    cwd: "~/project",
    cacheTokens: 0,
    messageCount: 2,
    endedAt: iso(60),
    sourcePath: null,
    agentId: "a1",
    ...overrides,
  };
}

function agent(overrides: Partial<FleetAgent> = {}): FleetAgent {
  return {
    id: "a1",
    provider: "claude-code",
    name: "Claude Code",
    machineName: "workstation",
    status: "idle",
    model: "claude-sonnet-5-5",
    sessions24h: 1,
    tokens: 1_500,
    lastSeenAt: iso(30),
    lastActiveLabel: "30 min ago",
    ...overrides,
  };
}

function input(overrides: Partial<TriageInput> = {}): TriageInput {
  return {
    now,
    sessions: [],
    agents: [],
    todayTokens: 0,
    previousDaysMedian: 0,
    medianSessionTokens: 0,
    states: {},
    settings: {
      dailyTokenBudget: null,
      sessionTokenThreshold: 1_000_000,
      quietMinutes: 10,
    },
    ...overrides,
  };
}

test("median handles odd, even, and empty inputs", () => {
  assert.equal(median([]), 0);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([1, 2, 3, 4]), 2.5);
});

test("empty fleet is all caught up", () => {
  const result = buildTriage(input());
  assert.equal(result.headline, "You're all caught up");
  assert.deepEqual(result.items, []);
});

test("meaningful unreviewed sessions appear; tiny sessions do not", () => {
  const meaningful = session({ tokensIn: 60_000, toolCalls: 10 });
  const tiny = session({ id: "s2", tokensIn: 100, toolCalls: 1 });
  const result = buildTriage(input({ sessions: [meaningful, tiny] }));
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].sessionId, "s1");
  assert.ok(result.items[0].reasons.some((r) => r.kind === "unreviewed"));
});

test("reviewed sessions stay hidden until new activity", () => {
  const s = session({ tokensIn: 60_000, toolCalls: 10, lastActivityAt: iso(30) });
  const reviewed = buildTriage(
    input({
      sessions: [s],
      states: { s1: { sessionId: "s1", reviewedAt: iso(20), snoozedUntil: null, pinned: false, note: null } },
    }),
  );
  assert.equal(reviewed.items.length, 0);

  const reopened = buildTriage(
    input({
      sessions: [s],
      states: { s1: { sessionId: "s1", reviewedAt: iso(60), snoozedUntil: null, pinned: false, note: null } },
    }),
  );
  assert.equal(reopened.items.length, 1);
});

test("snoozed sessions stay hidden until the snooze expires", () => {
  const s = session({ tokensIn: 60_000, toolCalls: 10 });
  const hidden = buildTriage(
    input({
      sessions: [s],
      states: { s1: { sessionId: "s1", reviewedAt: null, snoozedUntil: iso(-60), pinned: false, note: null } },
    }),
  );
  assert.equal(hidden.items.length, 0);
  const visible = buildTriage(
    input({
      sessions: [s],
      states: { s1: { sessionId: "s1", reviewedAt: null, snoozedUntil: iso(60), pinned: false, note: null } },
    }),
  );
  assert.equal(visible.items.length, 1);
});

test("token outliers and unreviewed work combine into one card", () => {
  const s = session({ tokensIn: 4_000_000, tokensOut: 1_000_000, toolCalls: 10 });
  const result = buildTriage(input({ sessions: [s], medianSessionTokens: 100_000 }));
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].severity, "high");
  assert.ok(result.items[0].reasons.some((r) => r.kind === "token_outlier"));
  assert.ok(result.items[0].reasons.some((r) => r.kind === "unreviewed"));
});

test("budget and spend spikes create fleet-level items", () => {
  const budget = buildTriage(
    input({ todayTokens: 2_000_000, settings: { dailyTokenBudget: 1_000_000, sessionTokenThreshold: 1_000_000, quietMinutes: 10 } }),
  );
  assert.equal(budget.items[0].entityType, "fleet");
  assert.equal(budget.items[0].severity, "critical");

  const spike = buildTriage(input({ todayTokens: 3_000_000, previousDaysMedian: 1_000_000 }));
  assert.ok(spike.items.some((i) => i.reasons.some((r) => r.kind === "spend_spike")));
});

test("quiet sessions are labeled as quiet, not stuck", () => {
  const s = session({ status: "idle", tokensIn: 200_000, lastActivityAt: iso(15) });
  const result = buildTriage(input({ sessions: [s] }));
  const quiet = result.items[0].reasons.find((r) => r.kind === "quiet");
  assert.ok(quiet);
  assert.match(quiet.title, /quiet/i);
  assert.doesNotMatch(quiet.title, /stuck/i);
});

test("pinned sessions are returned separately", () => {
  const s = session({ tokensIn: 60_000, toolCalls: 10, lastActivityAt: iso(30) });
  const result = buildTriage(
    input({
      sessions: [s],
      states: { s1: { sessionId: "s1", reviewedAt: iso(20), snoozedUntil: null, pinned: true, note: null } },
    }),
  );
  assert.equal(result.items.length, 0);
  assert.equal(result.pinned.length, 1);
});

test("recently offline agents are surfaced", () => {
  const a = agent({ status: "offline", lastSeenAt: iso(7 * 60) });
  const result = buildTriage(input({ agents: [a] }));
  assert.equal(result.items[0].entityType, "agent");
  assert.equal(result.items[0].agentId, "a1");
});
```

Run:
```bash
npm test
```

Expected: FAIL because `triage-rules.ts` does not exist.

- [ ] **Step 2: Implement `src/lib/triage-rules.ts`**

```ts
import type { FleetAgent, FleetSession, FleetSettings, TriageState } from "./fleet-data";

export type Severity = "critical" | "high" | "medium" | "low" | "info";

export interface TriageReason {
  kind: string;
  severity: Severity;
  title: string;
  detail: string;
  evidence: string[];
}

export interface TriageItem {
  id: string;
  entityType: "session" | "agent" | "fleet";
  title: string;
  provider?: string;
  model?: string | null;
  status?: string;
  tokens?: number;
  costUsd?: number | null;
  lastActivityAt?: string | null;
  cwd?: string | null;
  sessionId?: string;
  agentId?: string;
  severity: Severity;
  score: number;
  reasons: TriageReason[];
}

export interface TriageResult {
  headline: string;
  counts: Record<Severity, number>;
  items: TriageItem[];
  pinned: TriageItem[];
}

export interface TriageInput {
  now: number;
  sessions: FleetSession[];
  agents: FleetAgent[];
  todayTokens: number;
  previousDaysMedian: number;
  medianSessionTokens: number;
  states: Record<string, TriageState>;
  settings: Pick<FleetSettings, "dailyTokenBudget" | "sessionTokenThreshold" | "quietMinutes">;
  includeReviewed?: boolean;
}

const WEIGHT: Record<Severity, number> = {
  info: 0,
  low: 10,
  medium: 40,
  high: 70,
  critical: 100,
};

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function ageMs(iso: string | null | undefined, now: number): number {
  if (!iso) return Number.POSITIVE_INFINITY;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? now - t : Number.POSITIVE_INFINITY;
}

function highest(reasons: TriageReason[]): Severity {
  return reasons.reduce<Severity>(
    (best, r) => (WEIGHT[r.severity] > WEIGHT[best] ? r.severity : best),
    "info",
  );
}

function scoreFor(reasons: TriageReason[], tokens: number, lastActivityAt: string | null | undefined, now: number): number {
  const severity = Math.max(...reasons.map((r) => WEIGHT[r.severity]));
  const recency = Math.max(0, 1 - ageMs(lastActivityAt, now) / 86_400_000) * 20;
  const impact = Math.min(20, Math.log10(tokens + 1) * 3);
  return Math.round(severity + recency + impact);
}

function meaningful(s: FleetSession): boolean {
  return s.tokensIn + s.tokensOut >= 50_000 || s.toolCalls >= 5;
}

export function buildTriage(input: TriageInput): TriageResult {
  const items: TriageItem[] = [];
  const pinned: TriageItem[] = [];

  if (input.settings.dailyTokenBudget) {
    const budget = input.settings.dailyTokenBudget;
    if (input.todayTokens >= budget) {
      const reason: TriageReason = {
        kind: "budget_exceeded",
        severity: "critical",
        title: "Daily token budget exceeded",
        detail: `${Math.round((input.todayTokens / budget) * 100)}% of the ${budget.toLocaleString()} token budget is used.`,
        evidence: [`${input.todayTokens.toLocaleString()} tokens today`],
      };
      items.push({
        id: "fleet-budget",
        entityType: "fleet",
        title: "Daily token budget exceeded",
        severity: "critical",
        score: scoreFor([reason], input.todayTokens, null, input.now),
        reasons: [reason],
      });
    } else if (input.todayTokens >= budget * 0.8) {
      const reason: TriageReason = {
        kind: "budget_warning",
        severity: "high",
        title: "Approaching the daily token budget",
        detail: `${Math.round((input.todayTokens / budget) * 100)}% of today's budget is used.`,
        evidence: [`${input.todayTokens.toLocaleString()} tokens today`],
      };
      items.push({
        id: "fleet-budget",
        entityType: "fleet",
        title: "Approaching the daily token budget",
        severity: "high",
        score: scoreFor([reason], input.todayTokens, null, input.now),
        reasons: [reason],
      });
    }
  }

  if (input.previousDaysMedian > 0 && input.todayTokens >= input.previousDaysMedian * 2 && input.todayTokens > 250_000) {
    const reason: TriageReason = {
      kind: "spend_spike",
      severity: "high",
      title: "Token spend is running hot",
      detail: `Today is ${(input.todayTokens / input.previousDaysMedian).toFixed(1)}x your 7-day median.`,
      evidence: [
        `${input.todayTokens.toLocaleString()} tokens today`,
        `${Math.round(input.previousDaysMedian).toLocaleString()} median daily tokens`,
      ],
    };
    items.push({
      id: "fleet-spend-spike",
      entityType: "fleet",
      title: "Token spend is running hot",
      severity: "high",
      score: scoreFor([reason], input.todayTokens, null, input.now),
      reasons: [reason],
    });
  }

  for (const s of input.sessions) {
    const tokens = s.tokensIn + s.tokensOut;
    const state = input.states[s.id];
    const snoozed = state?.snoozedUntil && Date.parse(state.snoozedUntil) > input.now;
    if (snoozed) continue;

    const reviewed =
      Boolean(state?.reviewedAt) &&
      (!s.lastActivityAt || Date.parse(state!.reviewedAt!) >= Date.parse(s.lastActivityAt));
    const reasons: TriageReason[] = [];

    if (meaningful(s) && ageMs(s.lastActivityAt, input.now) <= 24 * 3600_000 && (!reviewed || input.includeReviewed)) {
      reasons.push({
        kind: reviewed ? "reviewed" : "unreviewed",
        severity: reviewed ? "info" : "medium",
        title: reviewed ? "Reviewed work" : "Unreviewed work",
        detail: `${s.title} has ${tokens.toLocaleString()} tokens and ${s.toolCalls} tool calls.`,
        evidence: [s.provider, s.model ?? "unknown model", s.cwd ?? "unknown directory"],
      });
    }

    const outlierFloor = Math.max(input.settings.sessionTokenThreshold, input.medianSessionTokens * 3);
    if (tokens > 0 && tokens >= outlierFloor) {
      reasons.push({
        kind: "token_outlier",
        severity: "high",
        title: "Unusually expensive session",
        detail: `${tokens.toLocaleString()} tokens, above the ${Math.round(outlierFloor).toLocaleString()} token outlier floor.`,
        evidence: [`${s.tokensIn.toLocaleString()} in`, `${s.tokensOut.toLocaleString()} out`, `${s.toolCalls} tool calls`],
      });
    }

    const quietMs = ageMs(s.lastActivityAt, input.now);
    if (s.status === "idle" && quietMs >= input.settings.quietMinutes * 60_000 && tokens >= 100_000) {
      reasons.push({
        kind: "quiet",
        severity: "medium",
        title: "Session went quiet",
        detail: `No activity for ${Math.floor(quietMs / 60_000)} min after ${tokens.toLocaleString()} tokens.`,
        evidence: [s.title, s.model ?? "unknown model"],
      });
    }

    if (reasons.length === 0) continue;
    const item: TriageItem = {
      id: `session-${s.id}`,
      entityType: "session",
      title: s.title,
      provider: s.provider,
      model: s.model,
      status: s.status,
      tokens,
      costUsd: null,
      lastActivityAt: s.lastActivityAt,
      cwd: s.cwd,
      sessionId: s.id,
      severity: highest(reasons),
      score: scoreFor(reasons, tokens, s.lastActivityAt, input.now),
      reasons,
    };
    if (state?.pinned) pinned.push(item);
    else if (!reviewed || input.includeReviewed) items.push(item);
  }

  for (const a of input.agents) {
    const age = ageMs(a.lastSeenAt, input.now);
    if (a.status !== "offline" || age < 6 * 3600_000 || age > 48 * 3600_000) continue;
    const reason: TriageReason = {
      kind: "agent_offline",
      severity: age > 24 * 3600_000 ? "high" : "medium",
      title: `${a.name} has been offline for ${Math.floor(age / 3600_000)} h`,
      detail: `${a.name} last checked in ${a.lastActiveLabel}.`,
      evidence: [a.machineName ?? "unknown machine", a.model ?? "unknown model"],
    };
    items.push({
      id: `agent-${a.id}`,
      entityType: "agent",
      title: reason.title,
      provider: a.provider,
      model: a.model,
      status: a.status,
      agentId: a.id,
      severity: reason.severity,
      score: scoreFor([reason], a.tokens, a.lastSeenAt, input.now),
      reasons: [reason],
    });
  }

  items.sort((a, b) => b.score - a.score);
  pinned.sort((a, b) => b.score - a.score);

  const counts: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const item of items) counts[item.severity]++;
  const attention = counts.critical + counts.high + counts.medium;
  const headline =
    attention === 0
      ? "You're all caught up"
      : attention === 1
        ? "1 thing needs you"
        : `${attention} things need you`;

  return { headline, counts, items, pinned };
}
```

- [ ] **Step 3: Run tests**

```bash
npm test
```

Expected: PASS. If the "quiet" test also produces an `unreviewed` reason, that is fine; it still asserts the quiet reason exists.

- [ ] **Step 4: Commit**

```bash
git add src/lib/triage-rules.ts src/lib/triage-rules.test.ts
git commit -m "feat: add deterministic fleet triage rules" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 4: Triage and metrics service

**Files:**
- Create: `src/lib/triage.ts`
- Test: `src/lib/triage.test.ts`

**Interfaces:**
- Consumes: `getFleetData`, `getUsageBuckets`, `getFleetSettings`, `getTriageStates`, `relLabel` from `fleet-data.ts`; `buildTriage`, `median` from `triage-rules.ts`; `estimateCostUsd` from `pricing.ts`; `formatCompact`, `formatUsd` from `format.ts`.
- Produces: `getTriageQueue(opts)`, `getFleetOverview(opts)`, `getAgentBreakdown(opts)`, `getSpendSeries(opts)`, `getSessionTable(opts)`, `getSessionDetail(sessionId)`, `getAgentComparison(opts)`, `getBudgetStatus(opts)`.

- [ ] **Step 1: Write the failing integration test**

Create `src/lib/triage.test.ts`:

```ts
process.env.FLEET_DEMO_MODE = "1";

import test from "node:test";
import assert from "node:assert/strict";
import {
  getAgentBreakdown,
  getBudgetStatus,
  getFleetOverview,
  getSessionTable,
  getSpendSeries,
  getTriageQueue,
} from "./triage";

test("demo triage queue has a headline and stats", async () => {
  const q = await getTriageQueue();
  assert.equal(q.mode, "demo");
  assert.ok(q.headline.length > 0);
  assert.ok(Array.isArray(q.items));
  assert.ok(q.stats.length >= 3);
});

test("demo overview and session table return rows", async () => {
  const overview = await getFleetOverview({ windowHours: 24 });
  assert.equal(overview.mode, "demo");
  assert.ok(overview.summary.sessions > 0);
  const table = await getSessionTable({ limit: 3 });
  assert.equal(table.rows.length, 3);
});

test("demo spend series and budget status work", async () => {
  const spend = await getSpendSeries({ windowDays: 7, groupBy: "day" });
  assert.ok(spend.series.length > 0);
  const budget = await getBudgetStatus({});
  assert.equal(budget.mode, "demo");
  assert.equal(budget.status, "unset");
  const agents = await getAgentBreakdown({ windowHours: 24 });
  assert.ok(agents.agents.length > 0);
});
```

Run:
```bash
npm test
```

Expected: FAIL because `triage.ts` does not exist.

- [ ] **Step 2: Implement `src/lib/triage.ts`**

```ts
import { formatCompact, formatUsd } from "./format";
import {
  getFleetData,
  getFleetSettings,
  getTriageStates,
  getUsageBuckets,
  relLabel,
  type FleetSession,
  type SessionRow,
} from "./fleet-data";
import { estimateCostUsd } from "./pricing";
import { buildTriage, median, type TriageItem } from "./triage-rules";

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

async function getTriageContext() {
  const [fleet, usage, settings] = await Promise.all([
    getFleetData(),
    getUsageBuckets(8),
    getFleetSettings(),
  ]);
  const states = await getTriageStates(fleet.sessions.map((s) => s.id));
  const dayTotals = new Map<string, number>();
  const dayCosts = new Map<string, { cost: number; complete: boolean }>();
  for (const b of usage.buckets) {
    const day = b.bucketStart.slice(0, 10);
    dayTotals.set(day, (dayTotals.get(day) ?? 0) + b.tokensIn + b.tokensOut);
    const cost = estimateCostUsd(b.model, b.tokensIn, b.tokensOut);
    const current = dayCosts.get(day) ?? { cost: 0, complete: true };
    if (cost === null) current.complete = false;
    else current.cost += cost;
    dayCosts.set(day, current);
  }
  const todayKey = new Date().toISOString().slice(0, 10);
  const todayTokens = dayTotals.get(todayKey) ?? 0;
  const todayCost = dayCosts.get(todayKey);
  const todayCostUsd = todayCost?.complete ? todayCost.cost : null;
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
    previousDaysMedian: median(previousDays),
    medianSessionTokens: median(fleet.sessions.slice(0, 50).map((s) => s.tokensIn + s.tokensOut)),
  };
}

export async function getTriageQueue(opts: { includeReviewed?: boolean; sinceHours?: number } = {}) {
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
  const attention = result.counts.critical + result.counts.high + result.counts.medium;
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
        tokens: sinceSessions.reduce((sum, s) => sum + s.tokensIn + s.tokensOut, 0),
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
    headline: result.headline,
    subhead:
      attention === 0
        ? "Nothing is on fire. Your fleet is humming."
        : `${result.counts.critical} critical · ${result.counts.high} high · ${result.counts.medium} to review`,
    stats: [
      { label: "Needs attention", value: String(attention) },
      { label: "Tokens today", value: formatCompact(ctx.todayTokens) },
      { label: "Agents live", value: String(ctx.fleet.agents.filter((a) => a.status !== "offline").length) },
      { label: "Est. spend", value: ctx.todayCostUsd === null ? "—" : formatUsd(ctx.todayCostUsd) },
      {
        label: "Since last visit",
        value: sinceLastVisit ? `${sinceLastVisit.sessions} sessions` : "—",
      },
    ],
    counts: result.counts,
    items: result.items.map(enrich),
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
  const sessions = fleet.sessions.filter((s) => s.startedAt && Date.parse(s.startedAt) >= since);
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
      { label: "Active agents", value: String(summary.agentsActive) },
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
      (s) => s.provider === a.provider && s.startedAt && Date.parse(s.startedAt) >= since,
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

export async function getSpendSeries(opts: { windowDays?: number; groupBy?: "day" | "provider" } = {}) {
  const windowDays = Math.min(Math.max(opts.windowDays ?? 7, 1), 30);
  const groupBy = opts.groupBy ?? "day";
  const { mode, buckets } = await getUsageBuckets(windowDays);
  const groups = new Map<string, { label: string; tokens: number; cost: number; complete: boolean; provider?: string }>();
  for (const b of buckets) {
    const key = groupBy === "provider" ? b.provider : b.bucketStart.slice(0, 10);
    const label = groupBy === "provider" ? b.provider : key.slice(5);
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
  opts: { provider?: string; status?: string; search?: string; sort?: "started" | "tokens" | "tools"; limit?: number } = {},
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
  if (opts.sort === "tokens") rows.sort((a, b) => b.tokensIn + b.tokensOut - (a.tokensIn + a.tokensOut));
  else if (opts.sort === "tools") rows.sort((a, b) => b.toolCalls - a.toolCalls);
  const limit = Math.min(Math.max(opts.limit ?? 25, 1), 100);
  return { mode: fleet.mode, generatedAt: fleet.generatedAt, count: rows.length, rows: rows.slice(0, limit) };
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
    status: budget === null ? "unset" : percent! >= 100 ? "exceeded" : percent! >= 80 ? "warning" : "ok",
  };
}
```

- [ ] **Step 3: Run tests**

```bash
npm test
npm run typecheck
```

Expected: PASS. The demo dataset has no budget, so `getBudgetStatus` returns `status: "unset"`.

- [ ] **Step 4: Commit**

```bash
git add src/lib/triage.ts src/lib/triage.test.ts
git commit -m "feat: add fleet triage and metrics service" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"

---

### Task 5: Data tools, dashboard definition, and interpreter route

**Files:**
- Create: `src/lib/prompt-options.ts`
- Create: `src/lib/data-tools.ts`
- Create: `src/lib/dashboards.ts`
- Create: `src/app/api/interpreter/route.ts`
- Modify: `src/app/api/frontend-token/route.ts:12-19`
- Test: `src/lib/data-tools.test.ts`

**Interfaces:**
- Consumes: all functions from `triage.ts`; `openui`, `userId` from `openui.ts`; `librarySpec` from `src/generated/spec.json`.
- Produces: `dataTools`, `dashboards`, `dashboardContext`, `POST /api/interpreter`, `promptOptions`, `dashboardPromptOptions`.

- [ ] **Step 1: Create `src/lib/prompt-options.ts`**

```ts
import type { CloudPromptOptions } from "@openuidev/lang-core";
import { promptOptions as basePrompt } from "@openuidev/intelligent-ui-library";

const fleetPreamble =
  "You are Agent Fleet Cockpit, an operations assistant for a developer's local coding agents (Claude Code, OpenCode, Droid, Codex). Every fleet question must be answered from the fleet tools — get_fleet_summary, list_sessions, get_usage_series, and the dashboard tools — never from memory or guesses. If the tools return mode \"demo\", say the data is demo data.";

const fleetRules = [
  "Always call a fleet tool before answering any question about agents, sessions, tokens, models, or activity, and use its numbers verbatim. Never invent agent names, session titles, token counts, statuses, or times.",
  "For any overview, triage, comparison, or spend question, call create_dashboard with a prompt that names the data tools and layout. Do not print the numbers yourself; the dashboard queries them.",
  "When the user asks to change the current board, call edit_dashboard with the board id. When you need to know the current board, call get_dashboard.",
  "Overview answers: render root Col as FleetSummary first (mode and totals exactly from get_fleet_summary), then a Grid (2 columns) of AgentCard components for every agent the tool returned, then TokenChart when the user asks about usage over time.",
  "Session questions: call list_sessions (filter by provider when the user names an agent), then render one SessionCard per session in a Grid, most recent first. For more than three sessions, create a dashboard with SessionTable instead.",
  "Set AgentCard's ask prop to a concrete follow-up like \"Show recent sessions for Claude Code\" so its View sessions button continues the conversation.",
  "Use FleetAlert only when tool data shows a concrete problem. Quote the evidence (session title, hours, tokens) in the detail text.",
  "Relative times (\"4 min ago\") come from the tools — copy them verbatim, do not recompute or invent dates.",
];

const fleetExample = `Example: an overview answer built from get_fleet_summary + get_usage_series results:

$demo = true
root = Col([summary, agents, chart])
summary = FleetSummary("Your fleet, last 24 hours", "demo", 3, 16, 312300, 98200, "claude-sonnet-5-5")
a1 = AgentCard("Claude Code", "claude-code", "idle", "claude-sonnet-5-5", 6, 412800, "4 min ago", "Show recent sessions for Claude Code")
a2 = AgentCard("Droid", "droid", "running", "claude-haiku-5-5", 3, 96400, "just now", "Show recent sessions for Droid")
agents = Grid([a1, a2], 2)
chart = TokenChart("Tokens per hour", [{label: "09:00", tokens: 9800}, {label: "10:00", tokens: 12400}, {label: "11:00", tokens: 15800}])`;

export const promptOptions: CloudPromptOptions = {
  ...basePrompt,
  preamble: fleetPreamble,
  additionalRules: [...fleetRules, ...(basePrompt.additionalRules ?? [])],
  examples: [...(basePrompt.examples ?? []), fleetExample],
};

const dashboardPreamble =
  "You build live operations boards for a developer's coding-agent fleet. Every number must come from a Query() call. Never invent sessions, agents, tokens, costs, or times. Build one screenful with a clear hierarchy.";

const dashboardRules = [
    "Use Query(name, args, defaults, refreshSeconds) for every data need. The query must be the entire right-hand side of its statement. Access results with member syntax such as q.items.",
    "Always start with FleetBrief using the mode, headline, subhead, and stats returned by the data tool. Pass mode exactly as returned. When q.sinceLastVisit is present, add an InsightCallout titled \"Since your last visit\" with its session and token counts.",
    "For triage boards: q = Query(\"get_triage_queue\", {}, { mode: \"demo\", headline: \"Loading\", subhead: \"\", stats: [], items: [], pinned: [], counts: {} }, 60); then render TriageQueue(q.items) and, when present, TriageQueue(q.pinned, \"Pinned\").",
    "For fleet overviews: call get_fleet_overview, render its stats in FleetBrief, its agents in AgentPulse cards, and its sessions in SessionTable.",
    "For spend boards: call get_spend_series and render SpendChart(series, \"tokens\"). Use BudgetGauge when get_budget_status returns a budget.",
    "For comparisons: call get_agent_comparison and render ComparisonTable(rows).",
    "For session lists: call get_session_table and render SessionTable(rows). Use filters only when the user asked for them.",
    "Use Grid for side-by-side cards, Col for the page, and keep the board to one screenful. Do not render more than 7 triage cards; use the tool's items as-is.",
    "Set refreshSeconds to 60 on all queries so boards stay live without a model call.",
    "Never use Mutation. Triage actions are handled by the host application.",
];

const dashboardExamples = [
  `q = Query("get_triage_queue", {}, { mode: "demo", headline: "Loading", subhead: "", stats: [], items: [], pinned: [], counts: {}, sinceLastVisit: null }, 60)
root = Col([brief, queue])
brief = FleetBrief(q.headline, q.subhead, q.mode, q.stats)
queue = TriageQueue(q.items, "Needs attention")`,
  `overview = Query("get_fleet_overview", { windowHours: 24 }, { mode: "demo", stats: [], agents: [], sessions: [] }, 60)
spend = Query("get_spend_series", { windowDays: 7, groupBy: "day" }, { mode: "demo", series: [] }, 60)
root = Col([brief, agents, chart])
brief = FleetBrief("Fleet overview", "Last 24 hours", overview.mode, overview.stats)
agents = Grid([AgentPulse(a.name, a.provider, a.status, a.model, a.sessions24h, a.tokens, a.costUsd, a.lastActive)], 3)
chart = SpendChart("Tokens, last 7 days", spend.series, "tokens")`,
];

export const dashboardPromptOptions: CloudPromptOptions = {
  ...basePrompt,
  preamble: dashboardPreamble,
  additionalRules: [...dashboardRules, ...(basePrompt.additionalRules ?? [])],
  examples: [...dashboardExamples, ...(basePrompt.examples ?? [])],
};
```

- [ ] **Step 2: Create `src/lib/data-tools.ts`**

```ts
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
    description: "Per-agent sessions, tokens, estimated cost, status, and last activity for a time window.",
    parameters: jsonSchema(windowArgs),
    output: { mode: "demo", generatedAt: "2026-12-12T00:00:00.000Z", windowHours: 24, agents: [] },
    execute: async (args, _context, { signal }) => {
      aborted(signal);
      return getAgentBreakdown(windowArgs.parse(args));
    },
  },
  get_spend_series: {
    description: "Token and estimated-cost series grouped by day or provider for charts.",
    parameters: jsonSchema(spendArgs),
    output: { mode: "demo", generatedAt: "2026-12-12T00:00:00.000Z", windowDays: 7, groupBy: "day", series: [] },
    execute: async (args, _context, { signal }) => {
      aborted(signal);
      return getSpendSeries(spendArgs.parse(args));
    },
  },
  get_session_table: {
    description: "Filterable, sortable session rows with token, tool, cost, and triage state.",
    parameters: jsonSchema(sessionTableArgs),
    output: { mode: "demo", generatedAt: "2026-12-12T00:00:00.000Z", count: 0, rows: [] },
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
    output: { mode: "demo", generatedAt: "2026-12-12T00:00:00.000Z", windowDays: 7, rows: [] },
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
```

- [ ] **Step 3: Create `src/lib/dashboards.ts`**

```ts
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
```

- [ ] **Step 4: Create `src/app/api/interpreter/route.ts`**

```ts
import type { InterpreterRequest } from "@openuidev/server";
import { dashboardContext, dashboards } from "@/lib/dashboards";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: InterpreterRequest;
  try {
    body = (await request.json()) as InterpreterRequest;
  } catch {
    return Response.json({ error: { message: "Invalid JSON body" } }, { status: 400 });
  }
  if (!body || typeof body.name !== "string") {
    return Response.json({ error: { message: "name is required" } }, { status: 400 });
  }
  try {
    const result = await dashboards.interpreter.execute(body, dashboardContext, {
      signal: request.signal,
      timeoutMs: 60_000,
    });
    return Response.json({ result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const status = (error as { status?: number }).status ?? 500;
    return Response.json(
      { error: { message: error instanceof Error ? error.message : "Interpreter error" } },
      { status },
    );
  }
}
```

- [ ] **Step 5: Add no-store to the frontend token route**

Change both `NextResponse.json` calls in `src/app/api/frontend-token/route.ts`:

```ts
return NextResponse.json(
  { token, expires_at },
  { headers: { "Cache-Control": "private, no-store" } },
);
```

```ts
return NextResponse.json(
  { error: { message: (error as Error).message } },
  { status, headers: { "Cache-Control": "private, no-store" } },
);
```

- [ ] **Step 6: Write and run the data-tool test**

Create `src/lib/data-tools.test.ts`:

```ts
process.env.FLEET_DEMO_MODE = "1";

import test from "node:test";
import assert from "node:assert/strict";
import { dataTools } from "./data-tools";

test("get_triage_queue executes in demo mode", async () => {
  const result = (await dataTools.get_triage_queue.execute(
    {},
    { userId: "demo-user" },
    { signal: new AbortController().signal },
  )) as { mode: string; headline: string; items: unknown[] };
  assert.equal(result.mode, "demo");
  assert.ok(result.headline.length > 0);
  assert.ok(Array.isArray(result.items));
});

test("get_spend_series executes in demo mode", async () => {
  const result = (await dataTools.get_spend_series.execute(
    { windowDays: 7, groupBy: "day" },
    { userId: "demo-user" },
    { signal: new AbortController().signal },
  )) as { mode: string; series: unknown[] };
  assert.equal(result.mode, "demo");
  assert.ok(result.series.length > 0);
});
```

Run:
```bash
npm test
npm run typecheck
```

Expected: PASS.

- [ ] **Step 7: Smoke-test the interpreter route**

With the dev server running on port 3102:

```bash
curl -sS -X POST http://localhost:3102/api/interpreter \
  -H 'content-type: application/json' \
  -d '{"name":"get_triage_queue","arguments":{}}' | head -c 500
```

Expected: JSON containing `"mode":"live"` (or `"demo"` when `FLEET_DEMO_MODE=1`) and `headline`.

- [ ] **Step 8: Commit**

```bash
git add src/lib/prompt-options.ts src/lib/data-tools.ts src/lib/dashboards.ts src/app/api/interpreter/route.ts src/app/api/frontend-token/route.ts src/lib/data-tools.test.ts
git commit -m "feat: add OpenUI dashboard data tools and interpreter" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"

---

### Task 6: Fleet UI foundation and triage components

**Files:**
- Create: `src/lib/fleet-theme.ts`
- Create: `src/lib/fleet-action-context.ts`
- Create: `src/lib/fleet-components/brief.tsx`
- Create: `src/lib/fleet-components/triage.tsx`
- Create: `src/lib/fleet-components/agent-pulse.tsx`
- Create: `src/lib/fleet-components/insight-callout.tsx`
- Create: `src/lib/fleet-components/index.ts`
- Modify: `src/lib/library.tsx`

**Interfaces:**
- Produces: `FleetBrief`, `TriageQueue`, `TriageCard`, `AgentPulse`, `InsightCallout`, `FleetActionContext`, `useFleetActions`, `panelStyle`, `mutedStyle`, `titleStyle`, `labelStyle`, `inputStyle`, `buttonStyle`, `chipStyle`, `severityColor`.

- [ ] **Step 1: Create `src/lib/fleet-theme.ts`**

```ts
import type { CSSProperties } from "react";
import { formatCompact, formatUsd } from "./format";

export const panelStyle: CSSProperties = {
  border: "1px solid var(--fleet-border, #2a3042)",
  background: "var(--fleet-panel, #141824)",
  borderRadius: 14,
  padding: 16,
  color: "var(--fleet-text, #e8ecf4)",
};

export const mutedStyle: CSSProperties = {
  color: "var(--fleet-muted, #9aa3b8)",
  fontSize: 12,
};

export const titleStyle: CSSProperties = {
  color: "var(--fleet-text, #e8ecf4)",
  fontWeight: 700,
  fontSize: 15,
};

export const labelStyle: CSSProperties = {
  color: "var(--fleet-muted, #9aa3b8)",
  fontSize: 10,
  textTransform: "uppercase",
  letterSpacing: 1.2,
  fontWeight: 700,
};

export const inputStyle: CSSProperties = {
  background: "var(--fleet-panel-2, #1a1f2e)",
  border: "1px solid var(--fleet-border, #2a3042)",
  borderRadius: 8,
  color: "var(--fleet-text, #e8ecf4)",
  padding: "6px 10px",
  fontSize: 12,
  outline: "none",
};

export function buttonStyle(kind: "primary" | "ghost" | "danger" = "ghost"): CSSProperties {
  const base: CSSProperties = {
    borderRadius: 8,
    padding: "6px 12px",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: 12,
    border: "1px solid var(--fleet-border, #2a3042)",
  };
  if (kind === "primary") {
    return { ...base, background: "var(--fleet-accent, #f97316)", color: "#111318", border: "1px solid transparent" };
  }
  if (kind === "danger") {
    return { ...base, background: "transparent", color: "var(--fleet-danger, #f27d8d)" };
  }
  return { ...base, background: "var(--fleet-panel-2, #1a1f2e)", color: "var(--fleet-text, #e8ecf4)" };
}

export function chipStyle(active: boolean): CSSProperties {
  return {
    ...buttonStyle(active ? "primary" : "ghost"),
    padding: "4px 9px",
    fontSize: 11,
  };
}

export function severityColor(severity?: string): string {
  if (severity === "critical" || severity === "danger") return "var(--fleet-danger, #f27d8d)";
  if (severity === "high" || severity === "warning") return "var(--fleet-warning, #f5c542)";
  if (severity === "medium") return "var(--fleet-accent, #f97316)";
  return "var(--fleet-info, #60a5fa)";
}

export { formatCompact, formatUsd };
```

- [ ] **Step 2: Create `src/lib/fleet-action-context.ts`**

```ts
"use client";

import { createContext, useContext } from "react";

export interface FleetActionHandlers {
  openSession?: (id: string) => void;
  reviewSession?: (id: string) => Promise<void>;
  snoozeSession?: (id: string, minutes: number) => Promise<void>;
  pinSession?: (id: string, pinned: boolean) => Promise<void>;
  ask?: (prompt: string) => void;
  showInBoard?: (filter: { provider?: string; search?: string }) => void;
  refresh?: () => void;
  filter?: { provider?: string; search?: string };
  mode?: "live" | "demo";
}

export const FleetActionContext = createContext<FleetActionHandlers | null>(null);
export const useFleetActions = () => useContext(FleetActionContext);
```

- [ ] **Step 3: Create `src/lib/fleet-components/brief.tsx`**

```tsx
"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { mutedStyle, panelStyle, titleStyle } from "../fleet-theme";

export const FleetBrief = defineComponent({
  name: "FleetBrief",
  description:
    "Header for a fleet board: headline, subhead, live/demo badge, and compact stats. Use once at the top.",
  props: z.object({
    headline: z.string(),
    subhead: z.string().optional(),
    mode: z.enum(["live", "demo"]).optional(),
    stats: z.array(z.object({ label: z.string(), value: z.string() })).optional(),
  }),
  component: function FleetBriefView({ props }) {
    return (
      <div
        style={{
          ...panelStyle,
          background:
            "linear-gradient(135deg, var(--fleet-panel, #141824), var(--fleet-panel-2, #1a1f2e))",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
          <div>
            <div style={{ ...titleStyle, fontSize: 24, letterSpacing: -0.5 }}>{props.headline}</div>
            {props.subhead ? <div style={{ ...mutedStyle, marginTop: 6 }}>{props.subhead}</div> : null}
          </div>
          <span
            style={{
              ...mutedStyle,
              border: "1px solid var(--fleet-border, #2a3042)",
              borderRadius: 999,
              padding: "2px 10px",
              whiteSpace: "nowrap",
            }}
          >
            {props.mode === "demo" ? "Demo data" : "Live data"}
          </span>
        </div>
        {props.stats?.length ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 24, marginTop: 18 }}>
            {props.stats.map((s) => (
              <div key={s.label}>
                <div style={{ fontSize: 22, fontWeight: 800 }}>{s.value}</div>
                <div style={mutedStyle}>{s.label}</div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    );
  },
});
```

- [ ] **Step 4: Create `src/lib/fleet-components/triage.tsx`**

```tsx
"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { useFleetActions, type FleetActionHandlers } from "../fleet-action-context";
import { buttonStyle, formatCompact, formatUsd, labelStyle, mutedStyle, panelStyle, severityColor, titleStyle } from "../fleet-theme";

const reasonSchema = z.object({
  kind: z.string(),
  severity: z.enum(["critical", "high", "medium", "low", "info"]),
  title: z.string(),
  detail: z.string(),
  evidence: z.array(z.string()),
});

const itemSchema = z.object({
  id: z.string(),
  entityType: z.enum(["session", "agent", "fleet"]),
  title: z.string(),
  provider: z.string().optional(),
  model: z.string().nullable().optional(),
  status: z.string().optional(),
  tokens: z.number().optional(),
  costUsd: z.number().nullable().optional(),
  lastActivityAt: z.string().nullable().optional(),
  cwd: z.string().nullable().optional(),
  sessionId: z.string().optional(),
  agentId: z.string().optional(),
  severity: z.enum(["critical", "high", "medium", "low", "info"]),
  score: z.number().optional(),
  reasons: z.array(reasonSchema),
});

type TriageItemData = z.infer<typeof itemSchema>;

function TriageCardView({ item, actions }: { item: TriageItemData; actions: FleetActionHandlers | null }) {
  const color = severityColor(item.severity);
  return (
    <div style={{ ...panelStyle, borderLeft: `4px solid ${color}` }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
        <div>
          <div style={labelStyle}>
            {item.severity} · {item.provider ?? item.entityType}
          </div>
          <div style={{ ...titleStyle, marginTop: 4 }}>{item.title}</div>
        </div>
        <div style={{ textAlign: "right", ...mutedStyle }}>
          {item.tokens !== undefined ? <div>{formatCompact(item.tokens)} tokens</div> : null}
          {item.costUsd !== undefined && item.costUsd !== null ? <div>{formatUsd(item.costUsd)}</div> : null}
        </div>
      </div>
      {item.reasons.map((reason) => (
        <div key={reason.kind} style={{ marginTop: 10 }}>
          <div style={{ color, fontWeight: 600, fontSize: 13 }}>{reason.title}</div>
          <div style={{ ...mutedStyle, marginTop: 2, lineHeight: 1.6 }}>{reason.detail}</div>
        </div>
      ))}
      {actions ? (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
          {item.sessionId && actions.openSession ? (
            <button type="button" style={buttonStyle("primary")} onClick={() => actions.openSession!(item.sessionId!)}>
              Review
            </button>
          ) : null}
          {item.sessionId && actions.snoozeSession ? (
            <button type="button" style={buttonStyle()} onClick={() => actions.snoozeSession!(item.sessionId!, 60)}>
              Snooze 1h
            </button>
          ) : null}
          {item.sessionId && actions.pinSession ? (
            <button type="button" style={buttonStyle()} onClick={() => actions.pinSession!(item.sessionId!, true)}>
              Pin
            </button>
          ) : null}
          {actions.ask ? (
            <button
              type="button"
              style={buttonStyle()}
              onClick={() => actions.ask!(`Tell me about "${item.title}"`)}
            >
              Ask
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export const TriageCard = defineComponent({
  name: "TriageCard",
  description: "One prioritized triage item with evidence and actions. Prefer TriageQueue for lists.",
  props: itemSchema,
  component: function TriageCardComponent({ props }) {
    const actions = useFleetActions();
    return <TriageCardView item={props} actions={actions} />;
  },
});

export const TriageQueue = defineComponent({
  name: "TriageQueue",
  description:
    "Prioritized list of things needing attention. Pass items exactly as returned by get_triage_queue.",
  props: z.object({
    items: z.array(itemSchema),
    title: z.string().optional(),
    emptyText: z.string().optional(),
  }),
  component: function TriageQueueView({ props }) {
    const actions = useFleetActions();
    return (
      <div style={{ display: "grid", gap: 12 }}>
        {props.title ? <div style={titleStyle}>{props.title}</div> : null}
        {props.items.length === 0 ? (
          <div style={{ ...panelStyle, ...mutedStyle }}>
            {props.emptyText ?? "Nothing needs attention right now."}
          </div>
        ) : (
          props.items.map((item) => <TriageCardView key={item.id} item={item} actions={actions} />)
        )}
      </div>
    );
  },
});
```

- [ ] **Step 5: Create `src/lib/fleet-components/agent-pulse.tsx`**

```tsx
"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { useFleetActions } from "../fleet-action-context";
import { buttonStyle, formatCompact, formatUsd, mutedStyle, panelStyle, titleStyle } from "../fleet-theme";

export const AgentPulse = defineComponent({
  name: "AgentPulse",
  description: "One agent's live status, sessions, tokens, cost, and last activity.",
  props: z.object({
    name: z.string(),
    provider: z.string(),
    status: z.enum(["running", "idle", "offline"]),
    model: z.string().nullable().optional(),
    sessions24h: z.number().optional(),
    tokens: z.number().optional(),
    costUsd: z.number().nullable().optional(),
    lastActive: z.string().optional(),
    machineName: z.string().nullable().optional(),
  }),
  component: function AgentPulseView({ props }) {
    const actions = useFleetActions();
    const dot =
      props.status === "running"
        ? "var(--fleet-success, #3fb96f)"
        : props.status === "idle"
          ? "var(--fleet-warning, #f5c542)"
          : "var(--fleet-muted, #6b7280)";
    return (
      <div style={{ ...panelStyle, minWidth: 220 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ width: 9, height: 9, borderRadius: 999, background: dot, display: "inline-block" }} />
          <span style={titleStyle}>{props.name}</span>
          <span style={mutedStyle}>{props.status}</span>
        </div>
        <div style={{ ...mutedStyle, marginTop: 10, lineHeight: 1.8 }}>
          <div>Model: {props.model ?? "—"}</div>
          <div>Sessions: {props.sessions24h ?? 0}</div>
          <div>Tokens: {formatCompact(props.tokens)}</div>
          <div>Est. cost: {formatUsd(props.costUsd)}</div>
          <div>Last active: {props.lastActive ?? "—"}</div>
          {props.machineName ? <div>Machine: {props.machineName}</div> : null}
        </div>
        {actions?.showInBoard ? (
          <button
            type="button"
            style={{ ...buttonStyle(), marginTop: 12 }}
            onClick={() => actions.showInBoard!({ provider: props.provider })}
          >
            Filter sessions
          </button>
        ) : null}
      </div>
    );
  },
});
```

- [ ] **Step 6: Create `src/lib/fleet-components/insight-callout.tsx`**

```tsx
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
```

- [ ] **Step 7: Create `src/lib/fleet-components/index.ts`**

```ts
export { FleetBrief } from "./brief";
export { TriageCard, TriageQueue } from "./triage";
export { AgentPulse } from "./agent-pulse";
export { InsightCallout } from "./insight-callout";
```

- [ ] **Step 8: Wire the components into `src/lib/library.tsx`**

Add imports:

```ts
import { AgentPulse, FleetBrief, InsightCallout, TriageCard, TriageQueue } from "./fleet-components";
```

Replace the `export const library = base.extend!({ ... })` block:

```ts
export const library = base.extend!({
  components: {
    add: [
      FleetSummary,
      AgentCard,
      SessionCard,
      FleetAlert,
      TokenChart,
      FleetBrief,
      TriageQueue,
      TriageCard,
      AgentPulse,
      InsightCallout,
    ],
  },
});

export { dashboardPromptOptions, promptOptions } from "./prompt-options";
```

Delete the old `fleetPreamble`, `fleetRules`, `fleetExample`, and `promptOptions` definitions at the bottom of `library.tsx`; they now live in `prompt-options.ts`.

- [ ] **Step 9: Regenerate the spec and typecheck**

```bash
npm run generate
npm run typecheck
```

Expected: `src/generated/spec.json` includes `FleetBrief`, `TriageQueue`, `TriageCard`, `AgentPulse`, and `InsightCallout`; typecheck passes.

- [ ] **Step 10: Commit**

```bash
git add src/lib/fleet-theme.ts src/lib/fleet-action-context.ts src/lib/fleet-components src/lib/library.tsx src/generated/spec.json
git commit -m "feat: add OpenUI triage component library" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 7: Data-display components

**Files:**
- Create: `src/lib/fleet-components/session-table.tsx`
- Create: `src/lib/fleet-components/spend-chart.tsx`
- Create: `src/lib/fleet-components/budget-gauge.tsx`
- Create: `src/lib/fleet-components/comparison-table.tsx`
- Create: `src/lib/fleet-components/timeline.tsx`
- Create: `src/lib/fleet-components/action-row.tsx`
- Modify: `src/lib/fleet-components/index.ts`
- Modify: `src/lib/library.tsx`

**Interfaces:**
- Consumes: `useFleetActions`, theme helpers, `formatCompact`, `formatUsd`.
- Produces: `SessionTable`, `SpendChart`, `BudgetGauge`, `ComparisonTable`, `Timeline`, `ActionRow`.

- [ ] **Step 1: Create `src/lib/fleet-components/session-table.tsx`**

```tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { useFleetActions } from "../fleet-action-context";
import { chipStyle, formatCompact, formatUsd, inputStyle, mutedStyle, panelStyle, titleStyle } from "../fleet-theme";

const rowSchema = z.object({
  id: z.string(),
  title: z.string(),
  provider: z.string(),
  model: z.string().nullable().optional(),
  status: z.string().optional(),
  tokensIn: z.number().optional(),
  tokensOut: z.number().optional(),
  toolCalls: z.number().optional(),
  startedLabel: z.string().optional(),
  cwd: z.string().nullable().optional(),
  costUsd: z.number().nullable().optional(),
});

export const SessionTable = defineComponent({
  name: "SessionTable",
  description: "Searchable, sortable session table. Pass rows from get_session_table. Row click opens detail.",
  props: z.object({
    rows: z.array(rowSchema),
    title: z.string().optional(),
  }),
  component: function SessionTableView({ props }) {
    const actions = useFleetActions();
    const [search, setSearch] = useState("");
    const [provider, setProvider] = useState("all");
    const [sort, setSort] = useState<"started" | "tokens" | "tools">("started");

    useEffect(() => {
      if (actions?.filter?.provider) setProvider(actions.filter.provider);
    }, [actions?.filter?.provider]);

    const providers = useMemo(
      () => ["all", ...Array.from(new Set(props.rows.map((r) => r.provider)))],
      [props.rows],
    );

    const rows = useMemo(() => {
      let out = props.rows.filter(
        (r) =>
          (provider === "all" || r.provider === provider) &&
          (search === "" ||
            r.title.toLowerCase().includes(search.toLowerCase()) ||
            (r.cwd ?? "").toLowerCase().includes(search.toLowerCase())),
      );
      if (sort === "tokens") out = [...out].sort((a, b) => (b.tokensIn ?? 0) + (b.tokensOut ?? 0) - ((a.tokensIn ?? 0) + (a.tokensOut ?? 0)));
      if (sort === "tools") out = [...out].sort((a, b) => (b.toolCalls ?? 0) - (a.toolCalls ?? 0));
      return out;
    }, [props.rows, provider, search, sort]);

    return (
      <div style={panelStyle}>
        {props.title ? <div style={{ ...titleStyle, marginBottom: 12 }}>{props.title}</div> : null}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search sessions"
            aria-label="Search sessions"
            style={{ ...inputStyle, minWidth: 180 }}
          />
          {providers.map((p) => (
            <button key={p} type="button" style={chipStyle(provider === p)} onClick={() => setProvider(p)}>
              {p}
            </button>
          ))}
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as "started" | "tokens" | "tools")}
            aria-label="Sort sessions"
            style={inputStyle}
          >
            <option value="started">Newest</option>
            <option value="tokens">Most tokens</option>
            <option value="tools">Most tools</option>
          </select>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: "left", color: "var(--fleet-muted, #9aa3b8)" }}>
                <th style={{ padding: "6px 8px" }}>Session</th>
                <th style={{ padding: "6px 8px" }}>Provider</th>
                <th style={{ padding: "6px 8px" }}>Model</th>
                <th style={{ padding: "6px 8px" }}>Status</th>
                <th style={{ padding: "6px 8px", textAlign: "right" }}>Tokens in/out</th>
                <th style={{ padding: "6px 8px", textAlign: "right" }}>Tools</th>
                <th style={{ padding: "6px 8px", textAlign: "right" }}>Cost</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.id}
                  tabIndex={0}
                  onClick={() => actions?.openSession?.(r.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") actions?.openSession?.(r.id);
                  }}
                  style={{
                    borderTop: "1px solid var(--fleet-border, #2a3042)",
                    cursor: actions?.openSession ? "pointer" : "default",
                  }}
                >
                  <td style={{ padding: "8px" }}>
                    <div style={{ color: "var(--fleet-text, #e8ecf4)" }}>{r.title}</div>
                    <div style={mutedStyle}>{r.cwd ?? "—"}</div>
                  </td>
                  <td style={{ padding: "8px" }}>{r.provider}</td>
                  <td style={{ padding: "8px" }}>{r.model ?? "—"}</td>
                  <td style={{ padding: "8px" }}>{r.status ?? "—"}</td>
                  <td style={{ padding: "8px", textAlign: "right" }}>
                    {formatCompact(r.tokensIn)} / {formatCompact(r.tokensOut)}
                  </td>
                  <td style={{ padding: "8px", textAlign: "right" }}>{r.toolCalls ?? 0}</td>
                  <td style={{ padding: "8px", textAlign: "right" }}>{formatUsd(r.costUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 ? <div style={{ ...mutedStyle, padding: 16 }}>No sessions match.</div> : null}
        </div>
      </div>
    );
  },
});
```

- [ ] **Step 2: Create `src/lib/fleet-components/spend-chart.tsx`**

```tsx
"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { useFleetActions } from "../fleet-action-context";
import { formatCompact, formatUsd, mutedStyle, panelStyle, titleStyle } from "../fleet-theme";

export const SpendChart = defineComponent({
  name: "SpendChart",
  description: "Bar chart of tokens or estimated cost over time. Pass series from get_spend_series.",
  props: z.object({
    title: z.string().optional(),
    series: z.array(
      z.object({
        label: z.string(),
        tokens: z.number(),
        costUsd: z.number().nullable().optional(),
        provider: z.string().optional(),
      }),
    ),
    mode: z.enum(["tokens", "cost"]).optional(),
  }),
  component: function SpendChartView({ props }) {
    const actions = useFleetActions();
    const mode = props.mode ?? "tokens";
    const values = props.series.map((p) => (mode === "cost" ? p.costUsd ?? 0 : p.tokens));
    const max = Math.max(1, ...values);
    return (
      <div style={panelStyle}>
        <div style={titleStyle}>{props.title ?? "Usage"}</div>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 160, marginTop: 16 }}>
          {props.series.map((point, i) => {
            const value = values[i];
            return (
              <button
                key={`${point.label}-${i}`}
                type="button"
                title={`${point.label}: ${mode === "cost" ? formatUsd(value) : formatCompact(value)}`}
                onClick={() => point.provider && actions?.showInBoard?.({ provider: point.provider })}
                style={{
                  flex: 1,
                  height: `${Math.max(3, (value / max) * 100)}%`,
                  background: "var(--fleet-accent, #f97316)",
                  border: 0,
                  borderRadius: "4px 4px 0 0",
                  cursor: point.provider ? "pointer" : "default",
                  opacity: value === 0 ? 0.25 : 1,
                }}
              />
            );
          })}
        </div>
        <div style={{ display: "flex", gap: 4, marginTop: 6 }}>
          {props.series.map((point, i) => (
            <div key={`${point.label}-${i}`} style={{ ...mutedStyle, flex: 1, textAlign: "center", fontSize: 9 }}>
              {i % Math.max(1, Math.ceil(props.series.length / 8)) === 0 ? point.label : ""}
            </div>
          ))}
        </div>
      </div>
    );
  },
});
```

- [ ] **Step 3: Create `src/lib/fleet-components/budget-gauge.tsx`**

```tsx
"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { formatCompact, mutedStyle, panelStyle, titleStyle } from "../fleet-theme";

export const BudgetGauge = defineComponent({
  name: "BudgetGauge",
  description: "Daily token budget usage and projected end-of-day state.",
  props: z.object({
    used: z.number(),
    budget: z.number().nullable().optional(),
    projected: z.number().optional(),
    label: z.string().optional(),
  }),
  component: function BudgetGaugeView({ props }) {
    const percent = props.budget ? Math.round((props.used / props.budget) * 100) : null;
    const color =
      percent === null
        ? "var(--fleet-info, #60a5fa)"
        : percent >= 100
          ? "var(--fleet-danger, #f27d8d)"
          : percent >= 80
            ? "var(--fleet-warning, #f5c542)"
            : "var(--fleet-success, #3fb96f)";
    return (
      <div style={panelStyle}>
        <div style={titleStyle}>{props.label ?? "Daily budget"}</div>
        {percent === null ? (
          <div style={{ ...mutedStyle, marginTop: 8 }}>No budget set.</div>
        ) : (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10 }}>
              <span style={{ fontSize: 22, fontWeight: 800 }}>{percent}%</span>
              <span style={mutedStyle}>
                {formatCompact(props.used)} / {formatCompact(props.budget)}
              </span>
            </div>
            <div style={{ height: 8, background: "var(--fleet-panel-2, #1a1f2e)", borderRadius: 999, marginTop: 8 }}>
              <div style={{ width: `${Math.min(100, percent)}%`, height: "100%", background: color, borderRadius: 999 }} />
            </div>
            {props.projected !== undefined ? (
              <div style={{ ...mutedStyle, marginTop: 8 }}>Projected: {formatCompact(props.projected)} tokens</div>
            ) : null}
          </>
        )}
      </div>
    );
  },
});
```

- [ ] **Step 4: Create `src/lib/fleet-components/comparison-table.tsx`**

```tsx
"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { formatCompact, formatUsd, mutedStyle, panelStyle, titleStyle } from "../fleet-theme";

export const ComparisonTable = defineComponent({
  name: "ComparisonTable",
  description: "Provider or model comparison rows from get_agent_comparison.",
  props: z.object({
    title: z.string().optional(),
    rows: z.array(
      z.object({
        label: z.string(),
        sessions: z.number(),
        tokens: z.number(),
        costUsd: z.number().nullable().optional(),
        tokensPerSession: z.number().optional(),
      }),
    ),
  }),
  component: function ComparisonTableView({ props }) {
    return (
      <div style={panelStyle}>
        {props.title ? <div style={{ ...titleStyle, marginBottom: 12 }}>{props.title}</div> : null}
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left", color: "var(--fleet-muted, #9aa3b8)" }}>
              <th style={{ padding: "6px 8px" }}>Provider</th>
              <th style={{ padding: "6px 8px", textAlign: "right" }}>Sessions</th>
              <th style={{ padding: "6px 8px", textAlign: "right" }}>Tokens</th>
              <th style={{ padding: "6px 8px", textAlign: "right" }}>Tokens/session</th>
              <th style={{ padding: "6px 8px", textAlign: "right" }}>Est. cost</th>
            </tr>
          </thead>
          <tbody>
            {props.rows.map((row) => (
              <tr key={row.label} style={{ borderTop: "1px solid var(--fleet-border, #2a3042)" }}>
                <td style={{ padding: "8px" }}>{row.label}</td>
                <td style={{ padding: "8px", textAlign: "right" }}>{row.sessions}</td>
                <td style={{ padding: "8px", textAlign: "right" }}>{formatCompact(row.tokens)}</td>
                <td style={{ padding: "8px", textAlign: "right" }}>{formatCompact(row.tokensPerSession)}</td>
                <td style={{ padding: "8px", textAlign: "right" }}>{formatUsd(row.costUsd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {props.rows.length === 0 ? <div style={{ ...mutedStyle, padding: 16 }}>No comparison data.</div> : null}
      </div>
    );
  },
});
```

- [ ] **Step 5: Create `src/lib/fleet-components/timeline.tsx`**

```tsx
"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { mutedStyle, panelStyle, titleStyle } from "../fleet-theme";

export const Timeline = defineComponent({
  name: "Timeline",
  description: "A compact lifecycle timeline for a session or agent.",
  props: z.object({
    title: z.string().optional(),
    events: z.array(z.object({ label: z.string(), at: z.string(), detail: z.string().optional() })),
  }),
  component: function TimelineView({ props }) {
    return (
      <div style={panelStyle}>
        {props.title ? <div style={{ ...titleStyle, marginBottom: 10 }}>{props.title}</div> : null}
        <div style={{ display: "grid", gap: 10 }}>
          {props.events.map((event, i) => (
            <div key={`${event.label}-${i}`} style={{ display: "flex", gap: 10 }}>
              <div style={{ width: 8, height: 8, borderRadius: 999, background: "var(--fleet-accent, #f97316)", marginTop: 5 }} />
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
```

- [ ] **Step 6: Create `src/lib/fleet-components/action-row.tsx`**

```tsx
"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { useFleetActions } from "../fleet-action-context";
import { buttonStyle } from "../fleet-theme";

export const ActionRow = defineComponent({
  name: "ActionRow",
  description: "A row of host-handled actions, such as asking a follow-up or opening a session.",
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
    if (!handlers) return null;
    return (
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {props.actions.map((action, i) => (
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
```

- [ ] **Step 7: Export and register the components**

Update `src/lib/fleet-components/index.ts`:

```ts
export { FleetBrief } from "./brief";
export { TriageCard, TriageQueue } from "./triage";
export { AgentPulse } from "./agent-pulse";
export { InsightCallout } from "./insight-callout";
export { SessionTable } from "./session-table";
export { SpendChart } from "./spend-chart";
export { BudgetGauge } from "./budget-gauge";
export { ComparisonTable } from "./comparison-table";
export { Timeline } from "./timeline";
export { ActionRow } from "./action-row";
```

In `src/lib/library.tsx`, import and add all ten components:

```ts
import {
  ActionRow,
  AgentPulse,
  BudgetGauge,
  ComparisonTable,
  FleetBrief,
  InsightCallout,
  SessionTable,
  SpendChart,
  Timeline,
  TriageCard,
  TriageQueue,
} from "./fleet-components";
```

Add `SessionTable`, `SpendChart`, `BudgetGauge`, `ComparisonTable`, `Timeline`, and `ActionRow` to the `components.add` array.

- [ ] **Step 8: Regenerate and typecheck**

```bash
npm run generate
npm run typecheck
```

Expected: PASS; `spec.json` contains all new components.

- [ ] **Step 9: Commit**

```bash
git add src/lib/fleet-components src/lib/library.tsx src/generated/spec.json
git commit -m "feat: add OpenUI session, spend, and comparison components" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"

---

### Task 8: Dashboard service, server actions, and seed script

**Files:**
- Create: `src/lib/server-guard.ts`
- Create: `src/lib/triage-store.ts`
- Create: `src/lib/dashboard-prompts.ts`
- Create: `src/lib/dashboard-service.ts`
- Create: `src/app/actions/triage.ts`
- Create: `src/app/actions/dashboards.ts`
- Create: `scripts/seed-dashboard.ts`
- Modify: `.env.example`

**Interfaces:**
- Consumes: `supabaseConfig`, `getSessionDetail`, `dashboards`, `dashboardContext`, `openui`, `userId`.
- Produces: `assertSameOrigin`, `markReviewed`, `snoozeSession`, `pinSession`, `saveTriageNote`, `updateFleetSettings`, `recordVisit`, `saveDefaultDashboardId`, `createMorningBrief`, `MORNING_BRIEF_PROMPT`, and all Server Actions.

- [ ] **Step 1: Create `src/lib/server-guard.ts`**

```ts
import "server-only";

import { headers } from "next/headers";

export async function assertSameOrigin(): Promise<void> {
  const h = await headers();
  const origin = h.get("origin");
  const host = h.get("host");
  if (!origin || !host) throw new Error("Forbidden");
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new Error("Forbidden");
  }
  if (originHost !== host) throw new Error("Forbidden");
}
```

- [ ] **Step 2: Create `src/lib/triage-store.ts`**

```ts
import "server-only";

import { createClient } from "@supabase/supabase-js";
import { getFleetSettings, supabaseConfig, type FleetSettings } from "./fleet-data";

export type ActionResult = { ok: true } | { ok: false; error: string };

function client() {
  const cfg = supabaseConfig();
  if (!cfg) return null;
  return {
    cfg,
    supabase: createClient(cfg.url, cfg.serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
  };
}

async function upsertTriage(sessionId: string, patch: Record<string, unknown>): Promise<ActionResult> {
  const c = client();
  if (!c) return { ok: false, error: "Demo mode: changes are disabled." };
  const now = new Date().toISOString();
  const { error } = await c.supabase.from("fleet_triage").upsert(
    { user_id: c.cfg.userId, session_id: sessionId, ...patch, updated_at: now },
    { onConflict: "user_id,session_id" },
  );
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function markReviewed(sessionId: string): Promise<ActionResult> {
  return upsertTriage(sessionId, { reviewed_at: new Date().toISOString() });
}

export async function snoozeSession(sessionId: string, minutes: number): Promise<ActionResult> {
  return upsertTriage(sessionId, {
    snoozed_until: new Date(Date.now() + minutes * 60_000).toISOString(),
  });
}

export async function pinSession(sessionId: string, pinned: boolean): Promise<ActionResult> {
  return upsertTriage(sessionId, { pinned });
}

export async function saveTriageNote(sessionId: string, note: string): Promise<ActionResult> {
  return upsertTriage(sessionId, { note });
}

export async function updateFleetSettings(patch: Partial<FleetSettings>): Promise<ActionResult> {
  const c = client();
  if (!c) return { ok: false, error: "Demo mode: changes are disabled." };
  const row: Record<string, unknown> = {
    user_id: c.cfg.userId,
    updated_at: new Date().toISOString(),
  };
  if (patch.dailyTokenBudget !== undefined) row.daily_token_budget = patch.dailyTokenBudget;
  if (patch.sessionTokenThreshold !== undefined) row.session_token_threshold = patch.sessionTokenThreshold;
  if (patch.quietMinutes !== undefined) row.quiet_minutes = patch.quietMinutes;
  if (patch.defaultDashboardId !== undefined) row.default_dashboard_id = patch.defaultDashboardId;
  if (patch.lastVisitAt !== undefined) row.last_visit_at = patch.lastVisitAt;
  if (patch.previousVisitAt !== undefined) row.previous_visit_at = patch.previousVisitAt;
  const { error } = await c.supabase.from("fleet_settings").upsert(row, { onConflict: "user_id" });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function recordVisit(): Promise<ActionResult> {
  const current = await getFleetSettings();
  if (current.lastVisitAt && Date.now() - Date.parse(current.lastVisitAt) < 30 * 60_000) {
    return { ok: true };
  }
  return updateFleetSettings({
    previousVisitAt: current.lastVisitAt,
    lastVisitAt: new Date().toISOString(),
  });
}

export async function saveDefaultDashboardId(id: string): Promise<ActionResult> {
  return updateFleetSettings({ defaultDashboardId: id });
}
```

- [ ] **Step 3: Create `src/lib/dashboard-prompts.ts`**

```ts
export const MORNING_BRIEF_PROMPT = `Build the Morning Brief board for my coding-agent fleet.
Use get_triage_queue for the headline, subhead, stats, and triage queue.
Use get_agent_breakdown with windowHours 24 for the agent lanes.
Use get_spend_series with windowDays 7 and groupBy "day" for the usage chart.
Layout: FleetBrief at the top, TriageQueue with q.items, a Grid of AgentPulse cards, then SpendChart.
If get_triage_queue returns pinned items, show a second TriageQueue titled "Pinned".
Use the mode, headline, subhead, and stats exactly as returned. Refresh every 60 seconds.`;
```

- [ ] **Step 4: Create `src/lib/dashboard-service.ts`**

```ts
import "server-only";

import { dashboardContext, dashboards } from "./dashboards";
import { MORNING_BRIEF_PROMPT } from "./dashboard-prompts";
import { openui, userId } from "./openui";
import { saveDefaultDashboardId } from "./triage-store";

export async function createMorningBrief(): Promise<{ id: string; response: string }> {
  const response = await dashboards.create(
    { title: "Morning Brief", prompt: MORNING_BRIEF_PROMPT },
    dashboardContext,
    { signal: AbortSignal.timeout(300_000) },
  );
  const list = await openui.artifacts.list({
    userId,
    kind: "dashboard",
    name: "Morning Brief",
    limit: 10,
  });
  const artifact = list.items.find((item) => item.name === "Morning Brief") ?? list.items[0];
  if (!artifact) throw new Error("Dashboard was created but could not be found.");
  await saveDefaultDashboardId(artifact.id);
  return { id: artifact.id, response };
}
```

- [ ] **Step 5: Create `src/app/actions/triage.ts`**

```ts
"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod/v4";
import { assertSameOrigin } from "@/lib/server-guard";
import { getSessionDetail } from "@/lib/triage";
import {
  markReviewed,
  pinSession,
  recordVisit,
  saveTriageNote,
  snoozeSession,
  updateFleetSettings,
} from "@/lib/triage-store";

const idSchema = z.string().uuid();
const readIdSchema = z.string().min(1).max(128);

export async function markReviewedAction(sessionId: string) {
  await assertSameOrigin();
  const parsed = idSchema.safeParse(sessionId);
  if (!parsed.success) return { ok: false as const, error: "Invalid session id" };
  const result = await markReviewed(parsed.data);
  if (result.ok) revalidatePath("/");
  return result;
}

export async function snoozeSessionAction(sessionId: string, minutes: number) {
  await assertSameOrigin();
  const parsed = idSchema.safeParse(sessionId);
  const mins = z.number().int().min(1).max(10_080).safeParse(minutes);
  if (!parsed.success || !mins.success) return { ok: false as const, error: "Invalid snooze" };
  const result = await snoozeSession(parsed.data, mins.data);
  if (result.ok) revalidatePath("/");
  return result;
}

export async function pinSessionAction(sessionId: string, pinned: boolean) {
  await assertSameOrigin();
  const parsed = idSchema.safeParse(sessionId);
  if (!parsed.success) return { ok: false as const, error: "Invalid session id" };
  const result = await pinSession(parsed.data, pinned);
  if (result.ok) revalidatePath("/");
  return result;
}

export async function saveTriageNoteAction(sessionId: string, note: string) {
  await assertSameOrigin();
  const parsed = idSchema.safeParse(sessionId);
  const text = z.string().max(2_000).safeParse(note);
  if (!parsed.success || !text.success) return { ok: false as const, error: "Invalid note" };
  const result = await saveTriageNote(parsed.data, text.data);
  if (result.ok) revalidatePath("/");
  return result;
}

export async function updateSettingsAction(patch: {
  dailyTokenBudget?: number | null;
  sessionTokenThreshold?: number;
  quietMinutes?: number;
}) {
  await assertSameOrigin();
  const parsed = z
    .object({
      dailyTokenBudget: z.number().int().positive().nullable().optional(),
      sessionTokenThreshold: z.number().int().positive().optional(),
      quietMinutes: z.number().int().min(1).max(120).optional(),
    })
    .safeParse(patch);
  if (!parsed.success) return { ok: false as const, error: "Invalid settings" };
  const result = await updateFleetSettings(parsed.data);
  if (result.ok) revalidatePath("/");
  return result;
}

export async function recordVisitAction() {
  await assertSameOrigin();
  return recordVisit();
}

export async function getSessionDetailAction(sessionId: string) {
  await assertSameOrigin();
  const parsed = readIdSchema.safeParse(sessionId);
  if (!parsed.success) return { ok: false as const, error: "Invalid session id" };
  const result = await getSessionDetail(parsed.data);
  if (!result.found) return { ok: false as const, error: "Session not found" };
  return { ok: true as const, mode: result.mode, session: result.session };
}
```

- [ ] **Step 6: Create `src/app/actions/dashboards.ts`**

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createMorningBrief } from "@/lib/dashboard-service";
import { assertSameOrigin } from "@/lib/server-guard";

export async function createMorningBriefAction() {
  await assertSameOrigin();
  try {
    const { id } = await createMorningBrief();
    revalidatePath("/");
    return { ok: true as const, id };
  } catch (error) {
    return {
      ok: false as const,
      error: error instanceof Error ? error.message : "Failed to create dashboard",
    };
  }
}
```

- [ ] **Step 7: Create `scripts/seed-dashboard.ts`**

```ts
import { createClient } from "@supabase/supabase-js";
import { dashboardContext, dashboards } from "../src/lib/dashboards";
import { MORNING_BRIEF_PROMPT } from "../src/lib/dashboard-prompts";
import { openui, userId } from "../src/lib/openui";

const response = await dashboards.create(
  { title: "Morning Brief", prompt: MORNING_BRIEF_PROMPT },
  dashboardContext,
  { signal: AbortSignal.timeout(300_000) },
);

const list = await openui.artifacts.list({
  userId,
  kind: "dashboard",
  name: "Morning Brief",
  limit: 10,
});
const artifact = list.items.find((item) => item.name === "Morning Brief") ?? list.items[0];
if (!artifact) throw new Error("Dashboard created but not found in artifact list");

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const fleetUser = process.env.FLEET_USER_ID;
let saved = false;
if (url && key && fleetUser) {
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await supabase.from("fleet_settings").upsert(
    {
      user_id: fleetUser,
      default_dashboard_id: artifact.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (error) throw error;
  saved = true;
}

console.log(JSON.stringify({ id: artifact.id, saved, response }, null, 2));
```

- [ ] **Step 8: Update `.env.example`**

Append:

```bash
# Optional: force demo data even when Supabase is configured (1 = on).
FLEET_DEMO_MODE=
# Optional: default OpenUI dashboard artifact id for demo deployments.
DEMO_DASHBOARD_ID=
# Optional: model used to build/edit dashboards (provider/model).
OPENUI_DASHBOARD_MODEL=
```

- [ ] **Step 9: Typecheck and seed the Morning Brief**

```bash
npm run typecheck
npm run seed:dashboard
```

Expected: JSON with a dashboard `id` and `saved: true`. The command can take 20–45 seconds.

Verify the saved id:

```sql
select default_dashboard_id from public.fleet_settings;
```

Expected: the same id.

- [ ] **Step 10: Commit**

```bash
git add src/lib/server-guard.ts src/lib/triage-store.ts src/lib/dashboard-prompts.ts src/lib/dashboard-service.ts src/app/actions/triage.ts src/app/actions/dashboards.ts scripts/seed-dashboard.ts .env.example
git commit -m "feat: add dashboard service and triage server actions" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"

---

### Task 9: AgentChat refactor, dashboard tools, and chat integration

**Files:**
- Create: `src/components/agent-chat.tsx`
- Modify: `src/components/cloud-chat.tsx`
- Modify: `src/app/chat/page.tsx`
- Modify: `src/agent.ts`
- Modify: `src/app/api/chat/route.ts:1-10`
- Modify: `src/lib/starters.tsx`

**Interfaces:**
- Consumes: `library` from `src/lib/library.tsx`; `defineLiveArtifactRenderer`; `dashboards`, `dashboardContext`.
- Produces: `AgentChat` with `variant`, `onOpenDashboard`, `pendingPrompt`, `onPendingPromptConsumed`; `create_dashboard`, `edit_dashboard`, `get_dashboard` tools.

- [ ] **Step 1: Create `src/components/agent-chat.tsx`**

This fixes a real bug: the old chat rendered the base library, not the fleet library, so `FleetSummary`, `AgentCard`, and the new components could not render.

```tsx
"use client";

import { useEffect, useRef } from "react";
import {
  AgentInterface,
  fetchLLM,
  langGraphAdapter,
  langGraphMessageFormat,
  ModelSwitcher,
  ThemeProvider,
  useOpenuiCloudStorage,
  useThemeModePreference,
  WelcomeMascot,
} from "@openuidev/react-ui";
import { OpenUICloudProvider } from "@openuidev/react-ui/cloud";
import { defineLiveArtifactRenderer } from "@openuidev/react-ui/cloud/agent-interface";
import { useTriggerAction } from "@openuidev/react-lang";
import { OpenUIWordmark } from "@/components/openui-wordmark";
import { usePersistedModel } from "@/hooks/use-persisted-model";
import { library } from "@/lib/library";
import { MODEL_OPTIONS } from "@/lib/models";
import { OPENUI_LOGO, STARTERS } from "@/lib/starters";

export interface DashboardArtifactRef {
  id?: string;
  response?: string;
}

interface AgentChatProps {
  variant?: "full" | "panel";
  onOpenDashboard?: (ref: DashboardArtifactRef) => void;
  pendingPrompt?: string | null;
  onPendingPromptConsumed?: () => void;
}

type DashboardRenderer = ReturnType<typeof defineLiveArtifactRenderer>;
type PreviewProps = Parameters<DashboardRenderer["preview"]>[0];
type PreviewControls = Parameters<DashboardRenderer["preview"]>[1];

function DashboardPreviewBridge({
  base,
  props,
  controls,
  onOpen,
}: {
  base: DashboardRenderer;
  props: PreviewProps;
  controls: PreviewControls;
  onOpen: (ref: DashboardArtifactRef) => void;
}) {
  const ref: DashboardArtifactRef | null = props.id
    ? { id: props.id }
    : props.response
      ? { response: props.response }
      : null;
  const key = ref?.id ?? ref?.response ?? "";
  useEffect(() => {
    if (ref) onOpen(ref);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return <>{base.preview(props, controls)}</>;
}

function ChatBridge({
  prompt,
  onConsumed,
}: {
  prompt?: string | null;
  onConsumed?: () => void;
}) {
  const trigger = useTriggerAction();
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (prompt && prompt !== last.current) {
      last.current = prompt;
      trigger(prompt);
      onConsumed?.();
    }
  }, [prompt, trigger, onConsumed]);
  return null;
}

export default function AgentChat({
  variant = "full",
  onOpenDashboard,
  pendingPrompt,
  onPendingPromptConsumed,
}: AgentChatProps) {
  const { setPreference, mode } = useThemeModePreference();
  const [selectedModel, setSelectedModel] = usePersistedModel();
  const onOpenRef = useRef(onOpenDashboard);
  onOpenRef.current = onOpenDashboard;

  const llm = fetchLLM({
    url: "/api/chat",
    streamAdapter: langGraphAdapter(),
    messageFormat: langGraphMessageFormat,
    body: { model: selectedModel },
  });

  const storage = useOpenuiCloudStorage({
    token: "/api/frontend-token",
    apiBaseUrl: "https://api.thesys.dev",
    features: { artifact: true },
  });

  const renderersRef = useRef<DashboardRenderer[] | null>(null);
  if (!renderersRef.current) {
    const base = defineLiveArtifactRenderer({
      library,
      interpreter: { url: "/api/interpreter" },
      label: "Fleet board",
    });
    renderersRef.current = [
      {
        ...base,
        preview: (props, controls) => (
          <DashboardPreviewBridge
            base={base}
            props={props}
            controls={controls}
            onOpen={(ref) => onOpenRef.current?.(ref)}
          />
        ),
      },
    ];
  }

  const modelSwitcher = (
    <ModelSwitcher models={MODEL_OPTIONS} value={selectedModel} onValueChange={setSelectedModel} />
  );

  return (
    <ThemeProvider mode={mode}>
      <OpenUICloudProvider token="/api/frontend-token">
        <AgentInterface
          storage={storage}
          llm={llm}
          componentLibrary={library}
          artifactRenderers={renderersRef.current ?? []}
          logoUrl={OPENUI_LOGO}
          theme={{ mode }}
          starters={STARTERS}
        >
          {variant === "panel" ? (
            <AgentInterface.Sidebar>
              <AgentInterface.SidebarHeader agentName="Fleet" />
              <AgentInterface.SidebarContent>
                <AgentInterface.NewChatButton />
              </AgentInterface.SidebarContent>
            </AgentInterface.Sidebar>
          ) : (
            <>
              <AgentInterface.SidebarHeader agentName={<OpenUIWordmark mode={mode} />} />
              <AgentInterface.SidebarFooter>
                <AgentInterface.ThemeModeToggle mode={mode} onModeChange={setPreference} />
              </AgentInterface.SidebarFooter>
            </>
          )}
          <AgentInterface.MobileHeader agentName="" logo={modelSwitcher} />
          <AgentInterface.ThreadHeader
            showChatTitle={false}
            start={
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {modelSwitcher}
                <ChatBridge prompt={pendingPrompt} onConsumed={onPendingPromptConsumed} />
              </div>
            }
          />
          <AgentInterface.Welcome
            image={<WelcomeMascot />}
            title="What needs you today?"
            description="Ask about your coding agents and get a live board back — triage, spend, sessions, and comparisons built from real fleet data."
            starterVariant="card"
            glowAnimation
          />
        </AgentInterface>
      </OpenUICloudProvider>
    </ThemeProvider>
  );
}
```

- [ ] **Step 2: Replace `src/components/cloud-chat.tsx`**

```tsx
export { default } from "./agent-chat";
```

- [ ] **Step 3: Update `src/app/chat/page.tsx`**

```tsx
import "@openuidev/react-ui/styles/index.css";

import AgentChat from "@/components/agent-chat";

export const dynamic = "force-dynamic";

export default function ChatPage() {
  return (
    <div style={{ height: "100dvh" }}>
      <AgentChat variant="full" />
    </div>
  );
}
```

- [ ] **Step 4: Add dashboard tools to `src/agent.ts`**

Add imports:

```ts
import type { DashboardTools } from "@openuidev/server";
import { dashboardContext, dashboards } from "./lib/dashboards";
```

Add before `CloudAgentState`:

```ts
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
```

Add them to the agent:

```ts
tools: [
  getFleetSummaryTool,
  listSessionsTool,
  getUsageSeriesTool,
  createDashboardTool,
  editDashboardTool,
  getDashboardTool,
],
```

- [ ] **Step 5: Add `maxDuration` to `src/app/api/chat/route.ts`**

Add after `export const runtime = "nodejs";`:

```ts
export const maxDuration = 300;
```

- [ ] **Step 6: Update `src/lib/starters.tsx`**

```ts
export const OPENUI_LOGO = "/openui-logo.svg";

export const STARTERS = [
  {
    displayText: "What needs me today?",
    prompt: "Build my morning brief: what needs my attention across the fleet today?",
  },
  {
    displayText: "Where did my tokens go?",
    prompt: "Show my token spend by agent and model for the last 7 days.",
  },
  {
    displayText: "Compare my agents",
    prompt: "Compare Claude Code, OpenCode, and Droid over the last 7 days.",
  },
  {
    displayText: "Show recent Claude Code sessions",
    prompt: "Show my recent Claude Code sessions with token usage, cost, and status.",
  },
];
```

- [ ] **Step 7: Regenerate, typecheck, and smoke the chat**

```bash
npm run generate
npm run typecheck
```

Expected: PASS.

Open `http://localhost:3102/chat`, ask **“What needs me today?”**, and verify:

1. A `create_dashboard` tool call runs.
2. A dashboard artifact card appears in the thread.
3. Opening it renders the fleet components (not "unknown component").

- [ ] **Step 8: Commit**

```bash
git add src/components/agent-chat.tsx src/components/cloud-chat.tsx src/app/chat/page.tsx src/agent.ts src/app/api/chat/route.ts src/lib/starters.tsx src/generated/spec.json
git commit -m "feat: wire OpenUI dashboard tools into fleet chat" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"

---

### Task 10: Command Center shell, Views rail, and live canvas

**Files:**
- Create: `src/components/command-center/command-center.tsx`
- Create: `src/components/command-center/views-rail.tsx`
- Create: `src/components/command-center/fleet-canvas.tsx`
- Modify: `src/app/page.tsx`
- Modify: `src/app/globals.css`
- Modify: `src/app/layout.tsx:11-15`

**Interfaces:**
- Consumes: `AgentChat`, `DashboardArtifactRef`, `LiveArtifactRenderer`, `useArtifactList`, artifact action hooks, `createMorningBriefAction`, `recordVisitAction`.
- Produces: `CommandCenter`, `ViewsRail`, `FleetCanvas`.

- [ ] **Step 1: Create `src/components/command-center/fleet-canvas.tsx`**

```tsx
"use client";

import { LiveArtifactRenderer } from "@openuidev/react-ui/cloud";
import type { DashboardArtifactRef } from "@/components/agent-chat";
import { library } from "@/lib/library";

export function FleetCanvas({
  artifact,
  refreshKey,
}: {
  artifact: DashboardArtifactRef | null;
  refreshKey: number;
}) {
  if (!artifact?.id && !artifact?.response) {
    return (
      <div className="fleet-empty">
        <h2>No board selected</h2>
        <p>Build your Morning Brief or pick a saved view.</p>
      </div>
    );
  }
  return (
    <div className="fleet-canvas">
      <LiveArtifactRenderer
        key={`${artifact.id ?? "response"}:${refreshKey}`}
        {...(artifact.id ? { id: artifact.id } : { response: artifact.response })}
        library={library}
        interpreter={{ url: "/api/interpreter" }}
        preview={false}
        enableProvenance
        pollInterval={30000}
      />
    </div>
  );
}
```

- [ ] **Step 2: Create `src/components/command-center/views-rail.tsx`**

```tsx
"use client";

import {
  useArtifactDelete,
  useArtifactList,
  useArtifactPin,
  useArtifactUnpin,
  useArtifactUpdate,
} from "@openuidev/react-ui/cloud";

interface ViewsRailProps {
  activeId?: string;
  mode: "live" | "demo";
  building: boolean;
  onSelect: (id: string) => void;
  onBuild: () => void;
}

export function ViewsRail({ activeId, mode, building, onSelect, onBuild }: ViewsRailProps) {
  const { artifacts, isLoading, error, refresh } = useArtifactList({
    filter: { type: "dashboard" },
  });
  const pin = useArtifactPin();
  const unpin = useArtifactUnpin();
  const remove = useArtifactDelete();
  const update = useArtifactUpdate();

  return (
    <aside className="fleet-rail">
      <div className="fleet-rail-brand">
        <span className="fleet-brand-mark">AF</span>
        <div>
          <div className="fleet-brand-title">Agent Fleet</div>
          <div className="fleet-brand-sub">{mode === "live" ? "Live from Supabase" : "Demo fleet"}</div>
        </div>
      </div>

      <button type="button" className="fleet-build-button" onClick={onBuild} disabled={building}>
        {building ? "Building…" : "+ New Morning Brief"}
      </button>

      <div className="fleet-rail-label">Views</div>
      {isLoading ? <div className="fleet-rail-muted">Loading views…</div> : null}
      {error ? (
        <div className="fleet-rail-error">
          {error.message}
          <button type="button" onClick={() => refresh()}>Retry</button>
        </div>
      ) : null}
      {!isLoading && artifacts.length === 0 ? (
        <div className="fleet-rail-muted">No saved boards yet.</div>
      ) : null}
      <div className="fleet-rail-list">
        {artifacts.map((artifact) => (
          <div
            key={artifact.id}
            className={`fleet-rail-item ${artifact.id === activeId ? "active" : ""}`}
          >
            <button type="button" className="fleet-rail-item-main" onClick={() => onSelect(artifact.id)}>
              <span className="fleet-rail-item-title">{artifact.title}</span>
              <span className="fleet-rail-item-meta">
                {artifact.pinned ? "Pinned · " : ""}
                {artifact.updatedAt ? new Date(artifact.updatedAt).toLocaleDateString() : ""}
              </span>
            </button>
            <div className="fleet-rail-item-actions">
              {artifact.pinned ? (
                <button type="button" title="Unpin" onClick={() => void unpin.unpin(artifact.id)}>−</button>
              ) : (
                <button type="button" title="Pin" onClick={() => void pin.pin(artifact.id)}>+</button>
              )}
              {artifact.isEditable ? (
                <button
                  type="button"
                  title="Rename"
                  onClick={() => {
                    const title = window.prompt("Board name", artifact.title);
                    if (title?.trim()) void update.update(artifact.id, { title: title.trim() });
                  }}
                >
                  ✎
                </button>
              ) : null}
              {artifact.isOwner ? (
                <button
                  type="button"
                  title="Delete"
                  onClick={() => {
                    if (window.confirm(`Delete "${artifact.title}"? This cannot be undone.`)) {
                      void remove.deleteArtifact(artifact.id);
                    }
                  }}
                >
                  ×
                </button>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}
```

- [ ] **Step 3: Create `src/components/command-center/command-center.tsx`**

```tsx
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { OpenUICloudProvider, useArtifactList } from "@openuidev/react-ui/cloud";
import AgentChat, { type DashboardArtifactRef } from "@/components/agent-chat";
import { createMorningBriefAction } from "@/app/actions/dashboards";
import { recordVisitAction } from "@/app/actions/triage";
import { FleetActionContext } from "@/lib/fleet-action-context";
import { FleetCanvas } from "./fleet-canvas";
import { ViewsRail } from "./views-rail";

export function CommandCenter({
  initialDashboardId,
  mode,
}: {
  initialDashboardId: string | null;
  mode: "live" | "demo";
}) {
  return (
    <OpenUICloudProvider token="/api/frontend-token">
      <CommandCenterInner initialDashboardId={initialDashboardId} mode={mode} />
    </OpenUICloudProvider>
  );
}

function CommandCenterInner({
  initialDashboardId,
  mode,
}: {
  initialDashboardId: string | null;
  mode: "live" | "demo";
}) {
  const [active, setActive] = useState<DashboardArtifactRef | null>(
    initialDashboardId ? { id: initialDashboardId } : null,
  );
  const [refreshKey, setRefreshKey] = useState(0);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [filter, setFilter] = useState<{ provider?: string; search?: string }>({});
  const [building, setBuilding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const artifacts = useArtifactList({ filter: { type: "dashboard" } });

  useEffect(() => {
    if (!active && artifacts.artifacts.length > 0) setActive({ id: artifacts.artifacts[0].id });
  }, [active, artifacts.artifacts]);

  useEffect(() => {
    if (mode === "live") void recordVisitAction().catch(() => undefined);
  }, [mode]);

  const openDashboard = useCallback((ref: DashboardArtifactRef) => {
    setActive(ref);
    setRefreshKey((k) => k + 1);
  }, []);

  const build = useCallback(async () => {
    setBuilding(true);
    setNotice(null);
    const result = await createMorningBriefAction();
    setBuilding(false);
    if (result.ok) {
      setActive({ id: result.id });
      setRefreshKey((k) => k + 1);
      artifacts.refresh();
    } else {
      setNotice(result.error);
    }
  }, [artifacts]);

  const ask = useCallback((prompt: string) => setPendingPrompt(prompt), []);
  const showInBoard = useCallback((next: { provider?: string; search?: string }) => setFilter(next), []);
  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  const handlers = useMemo(
    () => ({ ask, showInBoard, filter, mode, refresh }),
    [ask, showInBoard, filter, mode, refresh],
  );

  return (
    <div className="command-center">
      <ViewsRail
        activeId={active?.id}
        mode={mode}
        building={building}
        onSelect={(id) => setActive({ id })}
        onBuild={() => void build()}
      />
      <main className="fleet-main">
        <header className="fleet-topbar">
          <div>
            <div className="fleet-eyebrow">Agent Fleet Cockpit</div>
            <h1>What needs you today?</h1>
          </div>
          <div className="fleet-top-actions">
            <span className={`fleet-badge ${mode}`}>{mode === "live" ? "Live" : "Demo"}</span>
            <button type="button" onClick={refresh}>Refresh</button>
            <a href="/chat">Open chat</a>
          </div>
        </header>
        {notice ? <div className="fleet-notice">{notice}</div> : null}
        <FleetActionContext.Provider value={handlers}>
          <FleetCanvas artifact={active} refreshKey={refreshKey} />
        </FleetActionContext.Provider>
      </main>
      <aside className="fleet-chat-pane">
        <AgentChat
          variant="panel"
          onOpenDashboard={openDashboard}
          pendingPrompt={pendingPrompt}
          onPendingPromptConsumed={() => setPendingPrompt(null)}
        />
      </aside>
    </div>
  );
}
```

- [ ] **Step 4: Replace `src/app/page.tsx`**

```tsx
import { CommandCenter } from "@/components/command-center/command-center";
import { getFleetData, getFleetSettings } from "@/lib/fleet-data";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [fleet, settings] = await Promise.all([getFleetData(), getFleetSettings()]);
  return <CommandCenter initialDashboardId={settings.defaultDashboardId} mode={fleet.mode} />;
}
```

- [ ] **Step 5: Add Command Center styles to `src/app/globals.css`**

Append:

```css
:root,
[data-openui-theme="light"] {
  --fleet-bg: #f5f1e8;
  --fleet-panel: #ffffff;
  --fleet-panel-2: #f0ebe1;
  --fleet-border: #d9d2c4;
  --fleet-text: #191919;
  --fleet-muted: #6f6a60;
  --fleet-accent: #e4572e;
  --fleet-success: #2f9e63;
  --fleet-warning: #c48a12;
  --fleet-danger: #c94356;
  --fleet-info: #3574b8;
}

[data-openui-theme="dark"] {
  --fleet-bg: #0b0d12;
  --fleet-panel: #141824;
  --fleet-panel-2: #1a1f2e;
  --fleet-border: #2a3042;
  --fleet-text: #e8ecf4;
  --fleet-muted: #9aa3b8;
  --fleet-accent: #f97316;
  --fleet-success: #3fb96f;
  --fleet-warning: #f5c542;
  --fleet-danger: #f27d8d;
  --fleet-info: #60a5fa;
}

body {
  background: var(--fleet-bg);
  color: var(--fleet-text);
}

.command-center {
  display: grid;
  grid-template-columns: 232px minmax(0, 1fr) 380px;
  height: 100dvh;
  overflow: hidden;
}

.fleet-rail {
  border-right: 1px solid var(--fleet-border);
  background: var(--fleet-panel);
  padding: 16px 12px;
  overflow-y: auto;
}

.fleet-rail-brand { display: flex; align-items: center; gap: 10px; margin-bottom: 18px; }
.fleet-brand-mark { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 10px; background: var(--fleet-accent); color: #111; font-weight: 900; }
.fleet-brand-title { font-weight: 800; font-size: 14px; }
.fleet-brand-sub { color: var(--fleet-muted); font-size: 11px; }
.fleet-build-button { width: 100%; padding: 9px 10px; border-radius: 9px; border: 1px solid var(--fleet-border); background: var(--fleet-panel-2); color: var(--fleet-text); font-weight: 650; cursor: pointer; }
.fleet-build-button:disabled { opacity: 0.6; cursor: wait; }
.fleet-rail-label { margin: 20px 8px 8px; color: var(--fleet-muted); font-size: 10px; text-transform: uppercase; letter-spacing: 1.2px; font-weight: 700; }
.fleet-rail-muted { color: var(--fleet-muted); font-size: 12px; padding: 8px; }
.fleet-rail-error { color: var(--fleet-danger); font-size: 12px; padding: 8px; }
.fleet-rail-list { display: grid; gap: 4px; }
.fleet-rail-item { display: flex; align-items: center; border-radius: 9px; }
.fleet-rail-item.active { background: var(--fleet-panel-2); }
.fleet-rail-item-main { flex: 1; min-width: 0; text-align: left; padding: 9px 10px; background: transparent; border: 0; color: var(--fleet-text); cursor: pointer; }
.fleet-rail-item-title { display: block; font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fleet-rail-item-meta { display: block; color: var(--fleet-muted); font-size: 10px; margin-top: 2px; }
.fleet-rail-item-actions { display: none; gap: 2px; padding-right: 6px; }
.fleet-rail-item:hover .fleet-rail-item-actions { display: flex; }
.fleet-rail-item-actions button { border: 0; background: transparent; color: var(--fleet-muted); cursor: pointer; padding: 4px; }

.fleet-main { overflow-y: auto; padding: 22px 26px 60px; min-width: 0; }
.fleet-topbar { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 20px; }
.fleet-topbar h1 { font-size: 26px; letter-spacing: -0.6px; font-weight: 800; }
.fleet-eyebrow { color: var(--fleet-muted); font-size: 11px; text-transform: uppercase; letter-spacing: 1.4px; font-weight: 700; margin-bottom: 4px; }
.fleet-top-actions { display: flex; align-items: center; gap: 10px; }
.fleet-top-actions button, .fleet-top-actions a { border: 1px solid var(--fleet-border); background: var(--fleet-panel); color: var(--fleet-text); border-radius: 8px; padding: 6px 10px; font-size: 12px; cursor: pointer; text-decoration: none; }
.fleet-badge { font-size: 11px; font-weight: 700; padding: 3px 9px; border-radius: 999px; }
.fleet-badge.live { color: var(--fleet-success); border: 1px solid var(--fleet-success); }
.fleet-badge.demo { color: var(--fleet-warning); border: 1px solid var(--fleet-warning); }
.fleet-notice { border: 1px solid var(--fleet-danger); color: var(--fleet-danger); border-radius: 10px; padding: 10px 12px; margin-bottom: 14px; font-size: 13px; }
.fleet-empty { border: 1px dashed var(--fleet-border); border-radius: 14px; padding: 40px; text-align: center; color: var(--fleet-muted); }
.fleet-canvas { min-height: 320px; }

.fleet-chat-pane { border-left: 1px solid var(--fleet-border); min-width: 0; height: 100dvh; background: var(--fleet-panel); }
.fleet-chat-pane .openui-agent-sidebar-container,
.fleet-chat-pane .openui-agent-sidebar-resize-edge { display: none !important; }
.fleet-chat-pane .openui-agent-container { width: 100% !important; }

@media (max-width: 1180px) {
  .command-center { grid-template-columns: 200px minmax(0, 1fr); }
  .fleet-chat-pane { position: fixed; right: 0; bottom: 0; width: min(420px, 100%); height: 62dvh; z-index: 40; box-shadow: -12px 0 40px rgba(0,0,0,.25); }
}

@media (max-width: 760px) {
  .command-center { grid-template-columns: 1fr; }
  .fleet-rail { display: none; }
  .fleet-main { padding: 16px 14px 70px; }
  .fleet-topbar { flex-direction: column; }
}

@media (prefers-reduced-motion: reduce) {
  * { scroll-behavior: auto !important; animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}
```

- [ ] **Step 6: Update metadata in `src/app/layout.tsx`**

```ts
export const metadata: Metadata = {
  title: "Agent Fleet Cockpit — what needs you today?",
  description:
    "A live OpenUI command center for your coding agents: triage, spend, sessions, and comparisons built from real fleet data.",
};
```

- [ ] **Step 7: Typecheck and verify the Command Center**

```bash
npm run typecheck
```

Expected: PASS.

Open `http://localhost:3102/` and verify:

1. Three panes render: Views rail, canvas, command chat.
2. The seeded Morning Brief appears in the canvas.
3. The Views rail lists the dashboard; clicking it loads it.
4. Asking a question in the command chat creates/updates the center canvas.

- [ ] **Step 8: Commit**

```bash
git add src/components/command-center src/app/page.tsx src/app/globals.css src/app/layout.tsx
git commit -m "feat: add three-pane Fleet Command Center" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"

---

### Task 11: Triage actions and session detail drawer

**Files:**
- Create: `src/components/command-center/fleet-action-provider.tsx`
- Create: `src/components/command-center/session-detail-drawer.tsx`
- Modify: `src/components/command-center/command-center.tsx`
- Modify: `src/app/globals.css`

**Interfaces:**
- Consumes: `markReviewedAction`, `snoozeSessionAction`, `pinSessionAction`, `saveTriageNoteAction`, `getSessionDetailAction`, `FleetActionContext`.
- Produces: `FleetActionProvider`, `SessionDetailDrawer`.

- [ ] **Step 1: Create `src/components/command-center/fleet-action-provider.tsx`**

```tsx
"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import {
  markReviewedAction,
  pinSessionAction,
  snoozeSessionAction,
} from "@/app/actions/triage";
import { FleetActionContext } from "@/lib/fleet-action-context";

export function FleetActionProvider({
  mode,
  filter,
  onAsk,
  onShowInBoard,
  onRefresh,
  onOpenSession,
  onError,
  children,
}: {
  mode: "live" | "demo";
  filter: { provider?: string; search?: string };
  onAsk: (prompt: string) => void;
  onShowInBoard: (filter: { provider?: string; search?: string }) => void;
  onRefresh: () => void;
  onOpenSession: (id: string) => void;
  onError: (message: string) => void;
  children: ReactNode;
}) {
  const [pending, setPending] = useState(false);

  const run = useCallback(
    async (fn: () => Promise<{ ok: boolean; error?: string }>) => {
      setPending(true);
      const result = await fn();
      setPending(false);
      if (!result.ok) onError(result.error ?? "Action failed");
      else onRefresh();
    },
    [onError, onRefresh],
  );

  const value = useMemo(
    () => ({
      mode,
      filter,
      openSession: onOpenSession,
      ask: onAsk,
      showInBoard: onShowInBoard,
      refresh: onRefresh,
      reviewSession: async (id: string) => {
        await run(() => markReviewedAction(id));
      },
      snoozeSession: async (id: string, minutes: number) => {
        await run(() => snoozeSessionAction(id, minutes));
      },
      pinSession: async (id: string, pinned: boolean) => {
        await run(() => pinSessionAction(id, pinned));
      },
    }),
    [mode, filter, onOpenSession, onAsk, onShowInBoard, onRefresh, run],
  );

  return (
    <FleetActionContext.Provider value={value}>
      {children}
      {pending ? <div className="fleet-action-pending">Saving…</div> : null}
    </FleetActionContext.Provider>
  );
}
```

- [ ] **Step 2: Create `src/components/command-center/session-detail-drawer.tsx`**

```tsx
"use client";

import { useEffect, useState } from "react";
import {
  getSessionDetailAction,
  markReviewedAction,
  pinSessionAction,
  saveTriageNoteAction,
  snoozeSessionAction,
} from "@/app/actions/triage";
import { formatCompact, formatUsd } from "@/lib/format";

type Detail = Extract<Awaited<ReturnType<typeof getSessionDetailAction>>, { ok: true }>["session"];

export function SessionDetailDrawer({
  sessionId,
  mode,
  onClose,
  onChanged,
  onAsk,
}: {
  sessionId: string | null;
  mode: "live" | "demo";
  onClose: () => void;
  onChanged: () => void;
  onAsk: (prompt: string) => void;
}) {
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!sessionId) {
      setData(null);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void getSessionDetailAction(sessionId).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setData(result.session);
        setNote(result.session.triage?.note ?? "");
      } else {
        setError(result.error);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!sessionId) return null;

  return (
    <div className="fleet-drawer-overlay" onClick={onClose}>
      <section className="fleet-drawer" onClick={(event) => event.stopPropagation()}>
        <header className="fleet-drawer-header">
          <div>
            <div className="fleet-eyebrow">Session detail</div>
            <h2>{data?.title ?? "Loading…"}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close">×</button>
        </header>

        {loading ? <p className="fleet-rail-muted">Loading session…</p> : null}
        {error ? <p className="fleet-notice">{error}</p> : null}

        {data ? (
          <>
            <div className="fleet-drawer-grid">
              <div><span>Provider</span><strong>{data.provider}</strong></div>
              <div><span>Model</span><strong>{data.model ?? "—"}</strong></div>
              <div><span>Status</span><strong>{data.status}</strong></div>
              <div><span>Started</span><strong>{data.startedLabel}</strong></div>
              <div><span>Tokens in</span><strong>{formatCompact(data.tokensIn)}</strong></div>
              <div><span>Tokens out</span><strong>{formatCompact(data.tokensOut)}</strong></div>
              <div><span>Cache tokens</span><strong>{formatCompact(data.cacheTokens)}</strong></div>
              <div><span>Tool calls</span><strong>{data.toolCalls}</strong></div>
              <div><span>Messages</span><strong>{data.messageCount}</strong></div>
              <div><span>Est. cost</span><strong>{formatUsd(data.costUsd)}</strong></div>
            </div>

            <div className="fleet-drawer-section">
              <h3>Directory</h3>
              <code>{data.cwd ?? "—"}</code>
            </div>

            <div className="fleet-drawer-section">
              <h3>Timeline</h3>
              {data.timeline.map((event) => (
                <div key={`${event.label}-${event.at}`} className="fleet-drawer-event">
                  <strong>{event.label}</strong>
                  <span>{new Date(event.at).toLocaleString()}</span>
                </div>
              ))}
            </div>

            <div className="fleet-drawer-section">
              <h3>Note</h3>
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={3}
                disabled={mode === "demo"}
                placeholder={mode === "demo" ? "Notes are disabled in demo mode" : "Add a handoff note…"}
              />
              <button
                type="button"
                disabled={mode === "demo"}
                onClick={async () => {
                  await saveTriageNoteAction(data.id, note);
                  onChanged();
                }}
              >
                Save note
              </button>
            </div>

            <div className="fleet-drawer-actions">
              <button
                type="button"
                className="primary"
                disabled={mode === "demo"}
                onClick={async () => {
                  await markReviewedAction(data.id);
                  onChanged();
                  onClose();
                }}
              >
                Mark reviewed
              </button>
              <button
                type="button"
                disabled={mode === "demo"}
                onClick={async () => {
                  await snoozeSessionAction(data.id, 60);
                  onChanged();
                  onClose();
                }}
              >
                Snooze 1h
              </button>
              <button
                type="button"
                disabled={mode === "demo"}
                onClick={async () => {
                  await pinSessionAction(data.id, !data.triage?.pinned);
                  onChanged();
                }}
              >
                {data.triage?.pinned ? "Unpin" : "Pin"}
              </button>
              <button
                type="button"
                onClick={() => {
                  onAsk(`Tell me about "${data.title}" (${data.id})`);
                  onClose();
                }}
              >
                Ask about this
              </button>
            </div>
          </>
        ) : null}
      </section>
    </div>
  );
}
```

- [ ] **Step 3: Wire the provider and drawer into `command-center.tsx`**

Add imports:

```ts
import { FleetActionProvider } from "./fleet-action-provider";
import { SessionDetailDrawer } from "./session-detail-drawer";
```

Add state:

```ts
const [detailId, setDetailId] = useState<string | null>(null);
```

Remove the old `handlers` `useMemo` and the `FleetActionContext` import. Replace the canvas block with:

```tsx
<FleetActionProvider
  mode={mode}
  filter={filter}
  onAsk={(prompt) => {
    setPendingPrompt(prompt);
    setDetailId(null);
  }}
  onShowInBoard={showInBoard}
  onRefresh={refresh}
  onOpenSession={setDetailId}
  onError={setNotice}
>
  <FleetCanvas artifact={active} refreshKey={refreshKey} />
  <SessionDetailDrawer
    sessionId={detailId}
    mode={mode}
    onClose={() => setDetailId(null)}
    onChanged={refresh}
    onAsk={(prompt) => {
      setPendingPrompt(prompt);
      setDetailId(null);
    }}
  />
</FleetActionProvider>
```

Remove the now-unused `FleetActionContext` import and `useMemo` import.

- [ ] **Step 4: Add drawer styles to `src/app/globals.css`**

```css
.fleet-drawer-overlay { position: fixed; inset: 0; background: rgba(0,0,0,.48); z-index: 60; display: flex; justify-content: flex-end; }
.fleet-drawer { width: min(500px, 100%); height: 100%; background: var(--fleet-panel); border-left: 1px solid var(--fleet-border); padding: 20px; overflow-y: auto; }
.fleet-drawer-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 18px; }
.fleet-drawer-header h2 { font-size: 20px; font-weight: 800; letter-spacing: -.3px; }
.fleet-drawer-header button { border: 1px solid var(--fleet-border); background: var(--fleet-panel-2); color: var(--fleet-text); border-radius: 8px; width: 32px; height: 32px; font-size: 20px; cursor: pointer; }
.fleet-drawer-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.fleet-drawer-grid div { background: var(--fleet-panel-2); border: 1px solid var(--fleet-border); border-radius: 10px; padding: 10px; }
.fleet-drawer-grid span { display: block; color: var(--fleet-muted); font-size: 10px; text-transform: uppercase; letter-spacing: 1px; }
.fleet-drawer-grid strong { display: block; margin-top: 4px; font-size: 14px; }
.fleet-drawer-section { margin-top: 18px; }
.fleet-drawer-section h3 { font-size: 12px; text-transform: uppercase; letter-spacing: 1px; color: var(--fleet-muted); margin-bottom: 8px; }
.fleet-drawer-section code { display: block; background: var(--fleet-panel-2); border: 1px solid var(--fleet-border); border-radius: 8px; padding: 10px; font-size: 12px; overflow-wrap: anywhere; }
.fleet-drawer-section textarea { width: 100%; background: var(--fleet-panel-2); border: 1px solid var(--fleet-border); color: var(--fleet-text); border-radius: 8px; padding: 10px; font: inherit; font-size: 13px; resize: vertical; }
.fleet-drawer-section button { margin-top: 8px; border: 1px solid var(--fleet-border); background: var(--fleet-panel-2); color: var(--fleet-text); border-radius: 8px; padding: 6px 10px; cursor: pointer; }
.fleet-drawer-event { display: flex; justify-content: space-between; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--fleet-border); font-size: 13px; }
.fleet-drawer-event span { color: var(--fleet-muted); }
.fleet-drawer-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 22px; }
.fleet-drawer-actions button { border: 1px solid var(--fleet-border); background: var(--fleet-panel-2); color: var(--fleet-text); border-radius: 8px; padding: 8px 12px; cursor: pointer; font-weight: 600; }
.fleet-drawer-actions button.primary { background: var(--fleet-accent); color: #111; border-color: transparent; }
.fleet-drawer-actions button:disabled, .fleet-drawer-section button:disabled { opacity: .45; cursor: not-allowed; }
.fleet-action-pending { position: fixed; bottom: 18px; left: 50%; transform: translateX(-50%); background: var(--fleet-text); color: var(--fleet-panel); padding: 8px 14px; border-radius: 999px; font-size: 12px; z-index: 80; }
```

- [ ] **Step 5: Typecheck and verify actions**

```bash
npm run typecheck
```

Expected: PASS.

In the browser:

1. Click a session row or a triage card's **Review** button.
2. The drawer opens with token, cost, and timeline data.
3. Click **Mark reviewed**; the drawer closes and the item leaves the queue.
4. Reopen a session and **Pin** it; verify it appears in the Pinned section.
5. Verify persistence:

```sql
select session_id, reviewed_at, pinned, snoozed_until from public.fleet_triage;
```

- [ ] **Step 6: Commit**

```bash
git add src/components/command-center src/app/globals.css
git commit -m "feat: add triage actions and session detail drawer" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"

---

### Task 12: Demo mode, empty/loading/error states, keyboard, and mobile

**Files:**
- Create: `src/app/loading.tsx`
- Create: `src/app/error.tsx`
- Modify: `src/components/command-center/fleet-canvas.tsx`
- Modify: `src/components/command-center/command-center.tsx`
- Modify: `src/app/globals.css`

**Interfaces:**
- Consumes: `createMorningBriefAction`, `FleetCanvas`, `AgentChat`.
- Produces: `Loading`, `Error`, mobile chat toggle, mobile views selector, keyboard shortcuts.

- [ ] **Step 1: Create `src/app/loading.tsx`**

```tsx
export default function Loading() {
  return (
    <div className="fleet-loading">
      <div className="fleet-loading-mark">AF</div>
      <div className="fleet-loading-bar" />
      <p>Loading your fleet…</p>
    </div>
  );
}
```

- [ ] **Step 2: Create `src/app/error.tsx`**

```tsx
"use client";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="fleet-error-page">
      <h1>Something went wrong</h1>
      <p>{error.message}</p>
      <button type="button" onClick={reset}>Try again</button>
    </div>
  );
}
```

- [ ] **Step 3: Add an empty-state action to `FleetCanvas`**

Update props and the empty branch:

```tsx
export function FleetCanvas({
  artifact,
  refreshKey,
  onBuild,
  building,
}: {
  artifact: DashboardArtifactRef | null;
  refreshKey: number;
  onBuild: () => void;
  building: boolean;
}) {
  if (!artifact?.id && !artifact?.response) {
    return (
      <div className="fleet-empty">
        <h2>Build your first board</h2>
        <p>Your Morning Brief is a live OpenUI dashboard built from your fleet data.</p>
        <button type="button" onClick={onBuild} disabled={building}>
          {building ? "Building your board…" : "Build Morning Brief"}
        </button>
      </div>
    );
  }
  // existing renderer return
}
```

- [ ] **Step 4: Add mobile chat toggle, mobile views, keyboard, and canvas props in `command-center.tsx`**

Add state:

```ts
const [chatOpen, setChatOpen] = useState(false);
```

Update `ask`:

```ts
const ask = useCallback((prompt: string) => {
  setPendingPrompt(prompt);
  setChatOpen(true);
}, []);
```

Add keyboard shortcut effect:

```ts
useEffect(() => {
  const onKey = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    const typing = target && /INPUT|TEXTAREA|SELECT/.test(target.tagName);
    if (event.key === "/" && !typing) {
      event.preventDefault();
      setChatOpen(true);
      const composer = document.querySelector<HTMLElement>(
        ".fleet-chat-pane textarea, .fleet-chat-pane [contenteditable='true']",
      );
      composer?.focus();
    }
  };
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
}, []);
```

Add a mobile view selector in the topbar:

```tsx
<select
  className="fleet-mobile-view-select"
  value={active?.id ?? ""}
  onChange={(event) => setActive({ id: event.target.value })}
  aria-label="Select board"
>
  {artifacts.artifacts.map((artifact) => (
    <option key={artifact.id} value={artifact.id}>{artifact.title}</option>
  ))}
</select>
```

Add the chat toggle button before the closing `.command-center` div:

```tsx
<button type="button" className="fleet-chat-toggle" onClick={() => setChatOpen((open) => !open)}>
  {chatOpen ? "Close chat" : "Ask your fleet"}
</button>
```

Change the chat pane class:

```tsx
<aside className={`fleet-chat-pane ${chatOpen ? "open" : ""}`}>
```

Pass the new canvas props:

```tsx
<FleetCanvas
  artifact={active}
  refreshKey={refreshKey}
  onBuild={() => void build()}
  building={building}
/>
```

- [ ] **Step 5: Add loading/error/mobile styles to `src/app/globals.css`**

```css
.fleet-loading, .fleet-error-page { min-height: 100dvh; display: grid; place-content: center; justify-items: center; gap: 14px; color: var(--fleet-muted); }
.fleet-loading-mark { width: 48px; height: 48px; display: grid; place-items: center; border-radius: 14px; background: var(--fleet-accent); color: #111; font-weight: 900; }
.fleet-loading-bar { width: 180px; height: 4px; border-radius: 999px; background: var(--fleet-panel-2); overflow: hidden; position: relative; }
.fleet-loading-bar::after { content: ""; position: absolute; inset: 0; background: var(--fleet-accent); animation: fleet-load 1.2s ease-in-out infinite; transform-origin: left; }
@keyframes fleet-load { 0% { transform: translateX(-100%); } 100% { transform: translateX(100%); } }
.fleet-error-page h1 { color: var(--fleet-text); font-size: 24px; }
.fleet-error-page button { border: 1px solid var(--fleet-border); background: var(--fleet-panel); color: var(--fleet-text); border-radius: 8px; padding: 8px 14px; cursor: pointer; }
.fleet-empty button { margin-top: 14px; border: 1px solid transparent; background: var(--fleet-accent); color: #111; border-radius: 8px; padding: 9px 14px; font-weight: 700; cursor: pointer; }
.fleet-empty button:disabled { opacity: .6; cursor: wait; }
.fleet-chat-toggle { display: none; }
.fleet-mobile-view-select { display: none; }

@media (max-width: 1180px) {
  .fleet-chat-pane { display: none; }
  .fleet-chat-pane.open { display: block; }
  .fleet-chat-toggle { display: block; position: fixed; right: 16px; bottom: 16px; z-index: 45; border: 1px solid transparent; background: var(--fleet-accent); color: #111; border-radius: 999px; padding: 11px 16px; font-weight: 800; box-shadow: 0 8px 30px rgba(0,0,0,.25); }
}

@media (max-width: 760px) {
  .fleet-mobile-view-select { display: block; width: 100%; background: var(--fleet-panel); color: var(--fleet-text); border: 1px solid var(--fleet-border); border-radius: 8px; padding: 8px; }
  .fleet-top-actions { width: 100%; flex-wrap: wrap; }
}
```

- [ ] **Step 6: Disable triage buttons in demo mode**

In `src/lib/fleet-components/triage.tsx`, inside `TriageCardView`, compute:

```ts
const demo = actions?.mode === "demo";
```

Add `disabled={demo}` and `style={{ ...buttonStyle("primary"), opacity: demo ? 0.45 : 1 }}` (or the corresponding `buttonStyle()` variant) to the Review, Snooze, and Pin buttons. Add `title={demo ? "Demo mode: changes are disabled" : undefined}`.

- [ ] **Step 7: Verify demo mode**

Start a demo server on a separate port:

```bash
FLEET_DEMO_MODE=1 npm run dev -- --port 3103
```

Open `http://localhost:3103/` and verify:

1. The badge reads **Demo**.
2. `/api/interpreter` returns `"mode":"demo"`:

```bash
curl -sS -X POST http://localhost:3103/api/interpreter -H 'content-type: application/json' -d '{"name":"get_triage_queue","arguments":{}}' | head -c 200
```

3. Triage actions show "Demo mode: changes are disabled." instead of mutating.
4. The layout works at 390px width, the chat toggle opens/closes, and `/` focuses the composer.

- [ ] **Step 7: Commit**

```bash
git add src/app/loading.tsx src/app/error.tsx src/components/command-center src/app/globals.css
git commit -m "feat: add demo mode, responsive shell, and loading states" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"

---

### Task 13: Documentation, full verification, and demo script

**Files:**
- Modify: `README.md`
- Create: `docs/demo-script.md`
**Interfaces:**
- Consumes: the completed app.
- Produces: final documentation and a verified production build.

- [ ] **Step 1: Update `README.md`**

Replace the intro and "Two surfaces" section with:

````markdown
# Agent Fleet Cockpit

**What needs you today?** Agent Fleet Cockpit is a live OpenUI command center
for your coding agents. It reads Claude Code, OpenCode, and Droid session
metadata from your machine, then answers with full-screen boards instead of
chat messages: a morning triage queue, spend analysis, agent comparisons, and
session drill-downs.

Built for [Burn The Chat](https://burnthechat.com) (Application track) with
[OpenUI](https://www.openui.com) and Supabase.

## The Command Center

- **Morning Brief** — a prioritized, evidence-backed queue of what needs
  attention: unreviewed work, token outliers, spend spikes, quiet sessions,
  offline agents, and budget thresholds.
- **Live OpenUI boards** — every board is an OpenUI Lang program rendered by
  `LiveArtifactRenderer`. Data refreshes through `/api/interpreter` without a
  model call.
- **Command chat** — ask for a board, then refine it. The model creates and
  edits dashboards with `create_dashboard`, `edit_dashboard`, and
  `get_dashboard`.
- **Session detail** — click any session for token/cost/timeline detail and
  review, snooze, pin, or annotate it.
- **Saved views** — pin OpenUI artifacts and return tomorrow to fresh data.

## Data flow

```text
collector/collect.mjs ──upsert──▶ Supabase (fleet_agents, agent_sessions,
  Claude Code JSONL               usage_buckets, fleet_triage, fleet_settings)
  OpenCode SQLite                          │
  Droid settings                           ▼
                              server data tools (read-only)
                                           │
                             /api/interpreter (OpenUI Query)
                                           │
                              LiveArtifactRenderer boards
```

The collector uploads aggregates only: titles, models, token totals,
tool-call and message counts, timestamps. Message contents are counted, never
sent.
````

Keep the existing setup/run sections, and add:

````markdown
## Useful commands

```bash
npm run dev              # Next.js dev server
npm test                 # triage, pricing, and data-tool tests
npm run typecheck        # TypeScript
npm run lint             # ESLint
npm run build            # production build
npm run seed:dashboard   # create the Morning Brief OpenUI dashboard
```

## Demo mode

Set `FLEET_DEMO_MODE=1` to force the seeded demo fleet even when Supabase is
configured. Mutations are disabled in demo mode. Set `DEMO_DASHBOARD_ID` to the
Morning Brief artifact id for a public demo deployment.

## Environment

See `.env.example`. Required for live mode:

- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `FLEET_USER_ID`
- `THESYS_API_KEY` (server-only, for OpenUI Gateway and dashboards)

Optional:

- `OPENUI_DASHBOARD_MODEL` — model that builds/edits dashboards
- `FLEET_DEMO_MODE=1` — force demo data
- `DEMO_DASHBOARD_ID` — default board for demo deployments
````

- [ ] **Step 2: Create `docs/demo-script.md`**

````markdown
# Buildathon demo script (2 minutes)

## 0:00–0:15 — The hook

Open the Command Center. Say:

> "I run Claude Code, OpenCode, and Droid on my machine. Every morning I used
> to reconstruct what happened from three tools. Now the answer is the
> interface: three things need me today."

Point to the headline, the evidence on the top triage card, and the Live badge.

## 0:15–0:40 — Triage, don't chat

Click the top card. The detail drawer shows token split, cost estimate,
model, directory, and timeline.

> "This isn't a generated claim. The board queries my Supabase data through
> OpenUI's interpreter, and every card shows its evidence."

Click **Mark reviewed**. The item leaves the queue.

## 0:40–1:10 — Ask for a new interface

In the command panel, ask:

> "Where did my tokens go this week?"

The center canvas becomes a spend board. Click a provider bar/row to filter the
session table.

> "I didn't navigate to analytics. I asked, and the answer became the screen."

## 1:10–1:35 — Save and return

Pin the board as **Spend Watch** in the Views rail. Refresh the page.

> "The board is an OpenUI artifact. Tomorrow it loads fresh data through the
> interpreter without another model call."

## 1:35–2:00 — Close

Open `/chat` and ask **“Compare my agents”**.

> "The same library renders chat, dashboards, and the command center. The chat
> is a control surface; the interface is the product."
````

- [ ] **Step 3: Run the full verification gate**

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

Expected: all pass. Fix any failures before continuing.

- [ ] **Step 4: Browser smoke test**

Use the `run` skill or browser automation to verify on `http://localhost:3102/`:

1. Morning Brief renders with Live data and a non-empty triage queue.
2. Clicking a triage card opens the detail drawer; Mark reviewed removes it.
3. Pinning persists after reload.
4. Asking “Where did my tokens go this week?” updates the center canvas.
5. The Views rail lists and reopens the new board.
6. `/chat` renders fleet components and opens dashboard artifacts.
7. At 390px width: chat toggle works, views selector works, no horizontal overflow.
8. With `FLEET_DEMO_MODE=1`: demo badge shows, `/api/interpreter` returns `"mode":"demo"`, and mutations are disabled.

- [ ] **Step 5: Commit**

```bash
git add README.md docs/demo-script.md .env.example
git commit -m "docs: document Fleet Command Center and demo flow" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

## Self-review

- **Spec coverage:** Command Center (Task 10), OpenUI live dashboards (Tasks 5, 8, 9, 10), triage engine (Tasks 3–5), schema/RLS (Task 1), actions (Tasks 8, 11), saved views (Tasks 8, 10), chat integration (Task 9), demo mode (Tasks 1, 5, 12), responsive/loading/error states (Task 12), tests/build (Tasks 1–13), and demo script (Task 13) all map to the spec.
- **Placeholder scan:** no TBD/TODO/fill-in steps; every code step includes concrete code.
- **Type consistency:** `FleetSession`, `FleetSettings`, `TriageState`, `TriageItem`, `SessionRow`, `SpendPoint`, `AgentPulseData`, `ComparisonRow`, `DashboardArtifactRef`, and all data-tool names are defined once and reused with the same names.
- **Known platform constraints:** `defineLiveArtifactRenderer` is imported from `@openuidev/react-ui/cloud/agent-interface`; `LiveArtifactRenderer`, `useArtifactList`, and artifact action hooks from `@openuidev/react-ui/cloud`; `defineDashboard` from `@openuidev/server`; `LibrarySpec` from `@openuidev/lang-core`.
```
```
```
```
```
```
```
```
```