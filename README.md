# Agent Fleet Cockpit

**Your coding agents, one board.** Agent Fleet Cockpit reads real session
data from the coding agents on your machine — Claude Code, OpenCode, and
Droid — and answers fleet questions as live interface instead of text:
summary tiles, agent cards, session cards, and token-usage charts drawn from
the same data the cockpit dashboard shows.

Built for [Burn The Chat](https://burnthechat.com) (Application track) with
[OpenUI](https://www.openui.com) and Supabase.

## Two surfaces, one dataset

- **`/` — Cockpit dashboard.** Fleet totals, per-agent cards with live
  status, a 24-hour token-usage chart, and a recent-sessions table. Server
  rendered from the same data layer the chat tools use.
- **`/chat` — Ask your fleet.** An OpenUI Agent Interface with a custom
  component library (`FleetSummary`, `AgentCard`, `SessionCard`,
  `FleetAlert`, `TokenChart`). The model must call the fleet tools first —
  it never invents numbers — then renders the answer with those components.
  AgentCard buttons ask the follow-up question for you.

## Data flow

```text
your machine                          Supabase (your project)         the app
collector/collect.mjs  ──upsert──▶  fleet_agents / agent_sessions ──▶ / (dashboard)
  Claude Code JSONL                 usage_buckets (RLS per user)      /chat (tools, server-side)
  OpenCode SQLite                   service-role key stays server     demo mode when unconfigured
  Droid session settings
```

The collector uploads aggregates only: titles, models, token totals,
tool-call and message counts, timestamps. Message contents are counted,
never sent.

## Run it

Requires Node.js 22+ (`node:sqlite` for the OpenCode parser).

```bash
npm install

# OpenUI Gateway key (server-side): opens a browser sign-in and writes .env
npx @openuidev/cli@latest generate-api-key

npm run dev   # http://localhost:3000 — dashboard at /, chat at /chat
```

With no Supabase env vars set, everything runs in **demo mode** with a
seeded fictional fleet. To go live:

1. Create a Supabase project and run [`supabase/schema.sql`](supabase/schema.sql)
   in the SQL editor (tables + row-level security for `fleet_agents`,
   `agent_sessions`, `usage_buckets`).
2. Fill `.env` (see [`.env.example`](.env.example)): `SUPABASE_URL`,
   `SUPABASE_SERVICE_ROLE_KEY`, and `FLEET_USER_ID` (your auth user's id).
   The service-role key is server-only — never commit it, never ship it to
   the browser.
3. On your machine, collect your real sessions:

   ```bash
   node collector/collect.mjs --dry-run   # preview aggregates, uploads nothing
   node collector/collect.mjs             # upload to Supabase
   ```

## Scripts

```bash
npm run dev         # dashboard + chat (regenerates the library spec first)
npm run typecheck
npm run lint
npm run build
npm run deploy      # OpenUI CLI preview deploy to Vercel
```

## Security notes

- `THESYS_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are server-only env vars;
  the browser only ever sees the anon key (if you configure sign-in) and the
  data the server chooses to return.
- Row-level security restricts every table to its owner's rows
  (`auth.uid() = user_id`); the collector writes with the service-role key
  from your own machine only.
- The collector never reads or uploads message contents — counts and
  metadata only. Run `--dry-run` to preview exactly what would be sent.
