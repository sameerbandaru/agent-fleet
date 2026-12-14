# Agent Fleet

**One place to pick up where your coding agents left off.** Review overnight
work, investigate unusual token usage, and prepare a handoff to another
agent. Fleet reads session metadata from Claude Code, OpenCode, and Droid.

[![Agent Fleet demo cover](demo/Agent-Fleet-cover.jpg)](https://raw.githubusercontent.com/sameerbandaru/agent-fleet/main/demo/Agent-Fleet.mp4)

[Watch the 1:53 demo](https://raw.githubusercontent.com/sameerbandaru/agent-fleet/main/demo/Agent-Fleet.mp4) · [Captions](demo/Agent-Fleet.srt) · [Video chapters](demo/Submission.md)

Built for [Burn The Chat](https://burnthechat.com) (Application track) with
[OpenUI](https://www.openui.com) and Supabase.

## The Command Center

- **Morning Brief** — a prioritized, evidence-backed queue of what needs
  attention. The first card gives you one place to start. A review saves the
  evidence you inspected together with your note, and new evidence can put
  the session back in the inbox.
- **Live OpenUI boards** — every board is an OpenUI Lang program rendered by
  `LiveArtifactRenderer`. Data refreshes through `/api/interpreter` without a
  model call.
- **Command chat** — ask for a board, then refine it. The model creates and
  edits dashboards with `create_dashboard`, `edit_dashboard`, and
  `get_dashboard`.
- **Token reports** — compare a session with others using the same model,
  the same provider, or the whole fleet. Review, snooze, pin, or annotate it.
- **Handoffs** — edit the task, notes and next step, then preview and copy a
  prompt for Codex, Claude Code, OpenCode, or Droid. Review it for sensitive
  information before sharing.
- **Recent sessions table** — search, sort, filter by provider, and click
  through to a session without asking the model.
- **Budget settings** — set a daily token budget, expensive-session threshold,
  and quiet-session window in Budget & alerts. The Morning Brief updates its
  alerts and budget gauge.
- **Saved views** — pin OpenUI artifacts and return tomorrow to fresh data.

- **Collision Radar** compares recently observed sessions with a matching
  workspace path so you can spot possible overlap and declare a split. It
  does not detect file conflicts, confirm concurrent execution, or send work.
- **Decision Cards** are decisions you write and link to a reported workspace.
  Open them from a later session in that workspace. Nothing is extracted from
  agent transcripts or shared with an agent automatically.
- **Overnight Replay** lets you scrub recorded starts and latest activity,
  compare two observations, and open the session behind a point. Reported
  usage totals describe the whole session, not usage at the cursor.
- **Budget Reserve** lets you compare a planned run and reserve with the
  recorded usage and daily limit. The plan is separate from confirming a
  daily alert limit. Alerts do not stop running agents.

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

npm run seed:dashboard   # create or refresh the Morning Brief board
npm run dev              # http://localhost:3000
```

With no Supabase env vars set, everything runs in **demo mode** with a seeded
fictional fleet. To go live:

1. Create a Supabase project and run [`supabase/schema.sql`](supabase/schema.sql)
   (or apply `supabase/migrations/*`) in the SQL editor.
2. Fill `.env` (see [`.env.example`](.env.example)): `SUPABASE_URL`,
   `SUPABASE_SERVICE_ROLE_KEY`, and `FLEET_USER_ID` (your auth user's id).
3. Optionally run `npm run seed:dashboard` to create or refresh the Morning
   Brief board. The workspace can also build it on demand.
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

Set `FLEET_DEMO_MODE=1` to run without live credentials or model calls.

The sandbox has two sample snapshots. In a fresh browser profile:

1. Open [the sandbox](http://localhost:3000/?demo=1), review the first flagged
   session, then **Save and mark reviewed**. Review one other session as a control.
2. Select **Advance to tomorrow**. The changed session returns for review;
   the unchanged session stays reviewed. Open the returned session to compare
   what you saw before with the new evidence.
3. Choose **Open sample board** and **Save sample board**. Reopen it from the
   brief to see the same OpenUI layout without a model call.

Reviews, notes, alerts, and the saved sample board stay in your browser.
The replay uses fictional data and doesn't start or control other agents.
See the [buildathon walkthrough](docs/demo-script.md) for the new demo sequence.

The `?demo=1` query parameter only switches the visible workspace; it does not
protect live routes. For a public sandbox, set `FLEET_DEMO_MODE=1` on the
server so `/chat`, `/api/chat`, `/api/interpreter`, and `/api/frontend-token`
are disabled. Keep a live instance private.

## Environment

Required for live mode:

- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `FLEET_USER_ID`
- `THESYS_API_KEY` (server-only, for OpenUI Gateway and dashboards)

Optional:

- `OPENUI_DASHBOARD_MODEL` — model that builds/edits dashboards
- `FLEET_DEMO_MODE=1` — run the local sandbox and disable live API routes
- `DEMO_DAILY_TOKEN_BUDGET` — demo budget (defaults to 2,000,000)

Existing private installations must apply the [inspected-review migration](supabase/migrations/20261214135000_review_inspected_snapshot.sql) before using the new review action. The sandbox does not need a database.

## Security notes

- `THESYS_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are server-only env vars;
  never commit them or ship them to the browser.
- Supabase RLS scopes every table to its owner. The server uses the service-role
  key only after scoping queries to `FLEET_USER_ID`.
- Server Actions check origin and validate input; neither check authenticates a user. The live app still assumes one private owner. Do not expose live routes or real fleet data without adding authenticated workspace access.
- The interpreter route is read-only and time-bounded. Dashboard tools never
  receive message contents.
