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
- **Recent sessions table** — search, sort, filter by provider, and click
  through to a session without asking the model.
- **Budget settings** — set a daily token budget, expensive-session threshold,
  and quiet-session window from the topbar. The Morning Brief updates its
  alerts and budget gauge.
- **Saved views** — pin OpenUI artifacts and return tomorrow to fresh data.

## Data flow

```text
collector/collect.mjs ──upsert──▶ Supabase
  Claude Code JSONL               fleet_agents / agent_sessions
  OpenCode SQLite                 usage_buckets
  Droid settings                  fleet_triage / fleet_settings
                                          │
                                          ▼
                              server data tools (read-only)
                                          │
                             /api/interpreter (OpenUI Query)
                                          │
                              LiveArtifactRenderer boards
```

The collector uploads aggregates only: titles, models, token totals,
tool-call and message counts, timestamps. Message contents are counted, never
sent.

## Run it

Requires Node.js 22+ (`node:sqlite` for the OpenCode parser).

```bash
npm install

# OpenUI Gateway key (server-side): opens a browser sign-in and writes .env
npx @openuidev/cli@latest generate-api-key

# Create the Supabase schema (SQL editor or `supabase db push`), then fill:
#   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, FLEET_USER_ID

npm run seed:dashboard   # creates the Morning Brief OpenUI dashboard
npm run dev              # http://localhost:3000
```

With no Supabase env vars set, everything runs in **demo mode** with a seeded
fictional fleet. To go live:

1. Create a Supabase project and run [`supabase/schema.sql`](supabase/schema.sql)
   (or apply `supabase/migrations/*`) in the SQL editor.
2. Fill `.env` (see [`.env.example`](.env.example)): `SUPABASE_URL`,
   `SUPABASE_SERVICE_ROLE_KEY`, and `FLEET_USER_ID` (your auth user's id).
3. Run `npm run seed:dashboard` to create the Morning Brief artifact and save
   its id in `fleet_settings`.
4. On your machine, collect your real sessions:

   ```bash
   node collector/collect.mjs --dry-run   # preview aggregates, uploads nothing
   node collector/collect.mjs             # upload to Supabase
   ```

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
Morning Brief artifact id for a public demo deployment. The demo fleet uses a
2,000,000-token daily budget by default so the budget gauge and alerts are
visible; override it with `DEMO_DAILY_TOKEN_BUDGET`.

## Environment

Required for live mode:

- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `FLEET_USER_ID`
- `THESYS_API_KEY` (server-only, for OpenUI Gateway and dashboards)

Optional:

- `OPENUI_DASHBOARD_MODEL` — model that builds/edits dashboards
- `FLEET_DEMO_MODE=1` — force demo data
- `DEMO_DASHBOARD_ID` — default board for demo deployments
- `DEMO_DAILY_TOKEN_BUDGET` — demo budget (defaults to 2,000,000)

## Security notes

- `THESYS_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are server-only env vars;
  never commit them or ship them to the browser.
- Supabase RLS scopes every table to its owner. The server uses the service-role
  key only after scoping queries to `FLEET_USER_ID`.
- Server Actions verify same-origin requests and validate input with Zod.
- The interpreter route is read-only and time-bounded. Dashboard tools never
  receive message contents.

## Demo script

See [`docs/demo-script.md`](docs/demo-script.md) for the two-minute buildathon
walkthrough.