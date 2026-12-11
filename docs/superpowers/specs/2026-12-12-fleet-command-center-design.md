# Agent Fleet Command Center — Design

Date: 2026-12-12
Status: Approved direction; ready for implementation planning

## 1. Context and goals

Agent Fleet Cockpit currently has two separate surfaces:

- `/` is a server-rendered dashboard with fleet totals, agent cards, a 24-hour
  token chart, and recent sessions.
- `/chat` is an OpenUI Agent Interface whose answers render fleet components
  inside a chat transcript.

The buildathon's "Burn The Chat" criteria reward usefulness, the right interface
for the answer, click/tap interaction, and UX polish. The current app has the
data, but its two surfaces are disconnected and its answers still read as chat
messages.

This project turns the app into a single **Fleet Command Center**: a daily
operations workspace where OpenUI renders every board, chat is a command
surface, and the user's first answer is "What needs me today?"

### Success criteria

A user can open the app and, within five seconds, understand:

1. How many things need attention today.
2. Which session or agent is responsible for each item.
3. What evidence triggered the item.
4. What action to take next.

The same user can then ask a natural-language question and see the center
canvas become a new, live, interactive board. They can save that board, return
tomorrow, and see fresh data without a new model call.

### Non-goals

- No remote control of local agent processes. The app does not kill, resume, or
  spawn agents.
- No message-content ingestion. The collector continues to upload aggregates
  only.
- No multi-tenant authentication system. The app remains a single-owner
  deployment; public demo mode uses the existing demo data path.
- No new charting library. OpenUI components render the visualizations.

## 2. Product experience

### 2.1 Command Center (`/`)

A three-pane workspace:

- **Left — Views rail.** Morning Brief, Fleet Overview, Spend Watch, Agent
  Compare, and saved OpenUI dashboards. Shows loading, empty, and error states.
  Saved views support pin/unpin, rename, and delete (owner only).
- **Center — canvas.** A full-screen OpenUI live dashboard. The default board is
  the Morning Brief. Filters, tables, and cards are interactive.
- **Right — command panel.** A collapsible chat panel. Users type a request or
  tap a suggestion; the model creates or edits the center dashboard. The panel
  shows concise status such as "Building your board…" and "Board updated".
  A link opens the full `/chat` experience.

On mobile, the layout collapses to one column: canvas first, command bar at the
bottom, views in a drawer, chat as a sheet.

### 2.2 Morning Brief / Triage Canvas

The default board answers "What needs me today?":

- A headline such as "3 things need you" plus a one-line summary.
- A prioritized queue of triage cards. Each card has severity, title, entity,
  evidence, a recommended next step, and actions.
- Agent lanes showing running/idle/offline state, sessions, tokens, and last
  activity.
- A compact spend/usage chart and a budget gauge when a budget is configured.
- A "Since your last visit" section.

Triage cards are deduplicated per entity: a session with three signals produces
one card with three reasons, not three cards.

### 2.3 Interactive dashboard

The Fleet Overview board has:

- KPI tiles for active agents, sessions, tokens in/out, estimated cost, and top
  model.
- An interactive session table with provider/status/search filters, sorting,
  and row click.
- Token charts by hour/day with a range control.
- Agent cards that filter the session table.

### 2.4 Chat and command flow

The chat model has three dashboard tools:

- `create_dashboard({ title, prompt })`
- `edit_dashboard({ id, prompt })`
- `get_dashboard({ id })`

For substantive fleet questions, the model creates or edits a board instead of
answering with numbers in prose. Short clarifying answers may stay in chat.

When a dashboard tool result arrives, the command panel automatically opens it
in the center canvas. The user can keep refining with "now group by model" or
"make this weekly". The board remains the primary artifact.

### 2.5 Detail drawer and actions

Clicking a session opens a drawer with:

- Title, provider, model, status, directory, start/last activity.
- Tokens in/out, cache tokens, tool calls, message count, estimated cost.
- Timeline of start, last activity, and end.
- Triage actions: Review, Snooze (1h / tomorrow / next week), Pin, Add note.
- Ask about this (opens chat with a concrete prompt) and Copy session ID.

Actions persist immediately and refresh the board. Reviewed items leave the
queue; snoozed items return when their snooze expires.

### 2.6 Hero demo path

1. Open the app: "3 things need you today."
2. Click the top triage card; show the evidence and cost breakdown.
3. Mark it reviewed; watch it leave the queue.
4. Ask "Where did today's tokens go?"; the canvas becomes a spend board.
5. Tap a provider bar/card to filter sessions.
6. Save the board as "Spend Watch" and pin it.
7. Reopen it later; data refreshes without a model call.

## 3. OpenUI architecture

### 3.1 Library

Extend the existing library in `src/lib/library.tsx` with the intelligent-ui
base plus these fleet components:

- `FleetBrief` — headline, mode badge, summary stats.
- `TriageQueue` — filtered/prioritized list of triage items.
- `TriageCard` — severity, title, evidence, recommendation, action buttons.
- `AgentPulse` — one agent's status, sessions, tokens, cost, last activity.
- `SessionTable` — searchable/sortable/filterable session rows.
- `SpendChart` — hourly/daily token or cost series with clickable segments.
- `BudgetGauge` — budget used/remaining and projected state.
- `ComparisonTable` — provider/model comparison.
- `InsightCallout` — an evidence-backed observation.
- `Timeline` — session lifecycle events.
- `ActionRow` — a compact row of host-provided actions.

All numbers come from data-tool results. The model chooses queries and layout,
not calculations. Relative times come from the tools verbatim.

### 3.2 Live dashboards

`src/lib/dashboards.ts` defines the dashboard builder:

- `openui.defineDashboard({ library, model, tools, promptOptions, maxToolRounds,
  reasoningEffort })`.
- The library spec is generated by `openui generate` and must match the library
  used by the renderer.
- Data tools are read-only, Zod-validated, return small JSON payloads, honor
  `AbortSignal`, and scope by the server-owned `FLEET_USER_ID`.

`src/app/api/interpreter/route.ts` executes dashboard queries through
`dashboards.interpreter.execute(...)`. It is required for live data; without it,
boards render but stay empty.

The center canvas uses `LiveArtifactRenderer` with the same library,
`interpreter={{ url: "/api/interpreter" }}`, polling, and provenance enabled.
The Views rail uses `useArtifactList` and the artifact pin/update/delete hooks.

### 3.3 Chat integration

The existing LangGraph agent in `src/agent.ts` gains the dashboard tools. The
route keeps the existing thread ownership checks and Gateway conversation
persistence. `export const maxDuration = 300` is added because dashboard builds
can take longer than a normal completion.

The command panel uses `AgentInterface` with a minimal `AgentInterface.Sidebar`
(no thread list; the Views rail owns navigation) and a dashboard artifact
renderer registered through `artifactRenderers`. The renderer maps
`create_dashboard` / `edit_dashboard` tool results to a compact inline card and
a full `LiveArtifactRenderer`. When a result arrives, a workspace context opens
that dashboard in the center canvas.

### 3.4 Data flow

```
collector/collect.mjs ──upsert──▶ Supabase
                                    │
                         server data tools (read-only)
                                    │
                       /api/interpreter ──▶ dashboard Query()
                                    │
                         LiveArtifactRenderer
                                    │
                           center canvas UI

chat command ──▶ /api/chat ──▶ LangGraph agent ──▶ create/edit dashboard
                                    │
                           OpenUI Cloud artifact
                                    │
                            center canvas opens
```

## 4. Triage and data model

### 4.1 Schema additions

Add an imperative migration via `supabase migration new`:

- `fleet_triage`
  - `id uuid pk default gen_random_uuid()`
  - `user_id uuid not null references auth.users(id) on delete cascade`
  - `session_id uuid not null references agent_sessions(id) on delete cascade`
  - `reviewed_at timestamptz` (null means open)
  - `snoozed_until timestamptz` (null or past means visible)
  - `pinned boolean not null default false`
  - `note text`
  - `created_at`, `updated_at`
  - unique `(user_id, session_id)`
  - RLS with `to authenticated` and `(select auth.uid()) = user_id` for both
    `using` and `with check`.
- `fleet_settings`
  - `user_id uuid pk references auth.users(id) on delete cascade`
  - `daily_token_budget bigint`
  - `session_token_threshold bigint not null default 1000000`
  - `quiet_minutes int not null default 10`
  - `default_dashboard_id text`
  - `last_visit_at timestamptz`
  - `previous_visit_at timestamptz`
  - `updated_at`
  - RLS as above.
- `agent_sessions_user_activity_idx` on `(user_id, last_activity_at desc)`.

The existing `agent_sessions` columns `cache_tokens`, `message_count`,
`ended_at`, and `source_path` are selected by the data layer; the collector
already writes cache/message counts and will populate `ended_at` when a
session is finished. Collector status becomes `running` for activity under
2 minutes, `idle` under 30 minutes, and `ended` after that; the UI treats these
as activity hints, not proof that a process is alive.

### 4.2 Derived signals

The triage engine is a pure, testable module (`src/lib/triage-rules.ts`) with
these signals:

| Signal | Rule | Severity |
|---|---|---|
| Budget exceeded | Today >= 100% of daily budget | critical |
| Budget warning | Today >= 80% of daily budget | high |
| Spend spike | Today >= 2x median of previous 7 days and > 250k tokens | high |
| Token outlier | Session tokens >= max(settings threshold, 3x recent median) | high |
| Unreviewed work | Meaningful session in last 24h and `reviewed_at` is null or older than new activity | medium |
| Quiet session | Collector status is `idle` and last activity >= `quiet_minutes` (default 10); label as "went quiet", never "stuck" | medium |
| Agent offline | Recently active agent offline > 6h / > 24h | medium / high |
| Model change | Session model differs from the agent's recent mode | low |

"Meaningful" means >= 50k tokens or >= 5 tool calls. Signals are combined per
session/agent and sorted by severity, recency, and token impact. The board shows
at most seven items, with a "View all" path to a filtered SessionTable.

Reviewed sessions stay hidden until new activity arrives after `reviewed_at`.
Snoozed sessions stay hidden until `snoozed_until`. Pinned sessions appear in a
separate Pinned section and are not auto-dismissed by review.

Cost estimates use a small pricing table for known models. Unknown models show
tokens only; estimates are labeled as estimates.

### 4.3 Data tools

`src/lib/data-tools.ts` exposes:

- `get_triage_queue({ includeReviewed?, sinceHours? })`
- `get_fleet_overview({ windowHours? })`
- `get_agent_breakdown({ windowHours? })`
- `get_spend_series({ windowDays?, groupBy? })`
- `get_session_table({ provider?, status?, search?, sort?, limit? })`
- `get_session_detail({ sessionId })`
- `get_agent_comparison({ windowDays? })`
- `get_budget_status({ windowDays? })`

Each tool returns `{ mode, generatedAt, ... }` so boards can show Live/Demo
badges. All tools work in demo mode with the seeded demo fleet.

### 4.4 Actions

Server Actions in `src/app/actions/triage.ts` provide `markReviewed`,
`snoozeSession`, `pinSession`, `saveTriageNote`, `updateSettings`, and
`recordVisit`. They:

- Validate input with Zod.
- Use the service-role client only on the server.
- Scope every write to `FLEET_USER_ID`.
- Return a typed result and never expose the service key.
- Are disabled in public demo mode.

## 5. Visual and UX direction

- Dark mission-control identity: graphite surfaces, warm off-white text, one
  vivid accent for action, amber/red reserved for attention states.
- Monospace for metrics, paths, and timestamps; a clean sans for prose.
- Purposeful motion: streaming status notch, subtle running pulse, animated
  chart bars, drawer transitions. Respect `prefers-reduced-motion`.
- Every surface has loading, empty, and error states. No blank screens.
- Keyboard: `/` focuses the command bar, `Esc` closes drawers.
- Mobile: one column, bottom command bar, full-screen detail sheet.
- Accessible contrast, visible focus rings, semantic buttons/labels.

## 6. Reliability and security

- Keep `THESYS_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` server-only.
- Frontend token route stays `Cache-Control: private, no-store`.
- Interpreter and dashboard tools are read-only and time-bounded.
- Thread ownership remains enforced in `/api/chat`; dashboard context uses the
  same user id for create/edit/get/interpreter/token calls.
- Demo mode never enables mutation actions.
- Dashboard library and generated spec stay in lockstep; CI/build fails on
  type errors.
- No service-role or secret values in logs, prompts, or client bundles.

## 7. Testing and verification

- Unit tests for triage rules and pricing (pure functions, `node:test` via
  `tsx`).
- Typecheck, lint, and production build must pass.
- Server smoke tests: interpreter route returns data; triage actions persist;
  demo mode works with Supabase env removed.
- Browser smoke: load `/`, verify the Morning Brief renders, click a triage
  card, mark reviewed, ask a question, open a generated board, save/pin it,
  and reload.
- Verify dashboard library spec and renderer library match.
- Check mobile width and reduced-motion behavior.

## 8. Implementation phases

1. **Data foundation:** migration, collector ended-at/status improvements,
   pricing, triage rules, data tools, interpreter route, dashboard definition.
2. **OpenUI library:** new components, prompt rules, generated spec, seeded
   Morning Brief dashboard.
3. **Command Center shell:** three-pane layout, Views rail, live canvas,
   detail drawer, action wiring, responsive behavior.
4. **Chat integration:** dashboard tools, artifact renderer, auto-open board,
   command panel, saved views.
5. **Polish and demo:** visual identity, motion, empty/loading/error states,
   demo mode, seeded demo path, README and demo script.
6. **Verification:** unit tests, typecheck, lint, build, and the full browser
   smoke path.

## 9. Files expected to change or be added

- `src/app/page.tsx` — Command Center entry.
- `src/app/chat/page.tsx`, `src/components/cloud-chat.tsx` — chat alignment.
- `src/app/api/chat/route.ts` — dashboard tools and `maxDuration`.
- `src/app/api/interpreter/route.ts` — new.
- `src/app/api/frontend-token/route.ts` — add `Cache-Control: private, no-store`.
- `src/agent.ts` — dashboard tools.
- `src/lib/library.tsx` — new components and prompt rules.
- `src/lib/dashboards.ts`, `src/lib/data-tools.ts`, `src/lib/triage.ts`,
  `src/lib/triage-rules.ts`, `src/lib/pricing.ts` — new.
- `src/lib/fleet-data.ts` — richer session fields and queries.
- `src/components/command-center/*` — shell, views rail, canvas, command
  panel, detail drawer, providers.
- `collector/collect.mjs` — ended-at/status/heartbeat improvements.
- `supabase/migrations/*` — new tables, indexes, RLS.
- `scripts/seed-dashboard.mjs` — seeds the Morning Brief artifact.
- `README.md` — product story and demo instructions.