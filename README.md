# Agent Fleet

**One place to pick up where your coding agents left off.** Review overnight
work, investigate unusual token usage, and prepare a handoff to another
agent. Fleet reads session metadata from Claude Code, OpenCode, and Droid.

[![Agent Fleet — Morning Review demo](public/og.jpg)](https://raw.githubusercontent.com/sameerbandaru/agent-fleet/main/demo/Agent-Fleet-Morning-Review.mp4)

[Watch the 1:55 demo](https://raw.githubusercontent.com/sameerbandaru/agent-fleet/main/demo/Agent-Fleet-Morning-Review.mp4) · [Captions](demo/Agent-Fleet-Morning-Review.srt) · [22-second preview](https://raw.githubusercontent.com/sameerbandaru/agent-fleet/main/demo/Agent-Fleet-Preview.mp4)

Built for [Burn The Chat](https://burnthechat.com) (Application track,
**Best Use of Monid**) with [OpenUI](https://www.openui.com),
[Monid](https://monid.ai) and Supabase.

## Try it for judges

**Live demo:** [https://agent-fleet-ecru.vercel.app/?demo=1](https://agent-fleet-ecru.vercel.app/?demo=1)
— no install, provider key, database or Monid credits needed. Choose **Check preview** in Morning Brief.

Or run the same credential-free demo locally (Node.js 22 or newer):

```bash
npm ci
npm run demo
```

Open http://127.0.0.1:3000/?demo=1 and choose **Check preview** in Morning Brief.
The deployed demo runs with `FLEET_DEMO_MODE=1` and `FLEET_SHIP_CHECK_REPLAY=1`,
so live API routes are disabled and only the recorded evidence pair is served.

1. **Morning Brief** — the sample decision is "Show cancellation terms before checkout." Choose **Check preview**.
2. **Compare** — choose **Show approved**, drag the slider, then choose **Show candidate**. The same refund sentence sits above Confirm booking in the reference and in the footer below it in the candidate.
3. **Decide** — **Copy fix request** copies text only. **Mark needs fix** saves the decision on this device; reload and choose **Revisit this preview**.

This replays two saved Monid captures of synthetic pages (recorded cost:
$0.004 total). It does not call Monid, approve a release or check a corrected
page. See [capture proof and replay setup](docs/ship-check-spike.md).

| Morning Brief | Check before shipping |
| --- | --- |
| ![Morning Brief with the sample decision](demo/screenshots/morning-brief.png) | ![The OpenUI comparison screen with two saved Monid captures](demo/screenshots/ship-check-open.png) |

![The sample replay board, with its OpenUI program shown below the board](demo/screenshots/sample-board.png)

## How OpenUI and Monid do the work

- **Monid captured both pages** through its API on Dec 15, 2026: USD $0.002 per
  capture, $0.004 total, each returning a 1920 x 1080 PNG, HTML and Markdown.
  The two 560 x 560 crops are bundled under
  [`demo/ship-check/evidence/`](demo/ship-check/evidence/README.md), checked by
  SHA-256, and served only as that exact recorded pair. The operator-run client
  that talks to Monid is [`scripts/monid-capture.mjs`](scripts/monid-capture.mjs)
  (`npm run monid -- discover|inspect|list|get|capture`); it is never called by the
  app and refuses unpriced runs or runs above its USD cap.
- **Check before shipping is an OpenUI screen, not a wrapped modal.** It is a
  7-statement OpenUI Lang program built in
  [`src/lib/ship-check-program.ts`](src/lib/ship-check-program.ts) from the base
  `Col` and `Text` primitives plus five registered components
  (`ShipCheckFinding`, `ShipCheckCompare`, `ShipCheckFacts`, `ShipCheckCopy`,
  `ShipCheckReview`), rendered by `Renderer` in
  [`ship-check-replay.tsx`](src/components/command-center/ship-check-replay.tsx).
  Open **OpenUI program** under the comparison to see the exact program that
  drew the screen; the leaf components own only the slider, copy and local
  review state.
- **The rest of the workspace is OpenUI too.** Saved boards are OpenUI Lang
  programs rendered by `LiveArtifactRenderer`; the model creates or edits them
  with `create_dashboard` / `edit_dashboard`; the fleet chat renders
  `FleetSummary`, `AgentCard`, `SessionCard`, `FleetAlert`, `TokenChart`,
  `TriageQueue`, `SessionTable`, `SpendChart` and the other library components.

| Surface | OpenUI Lang | Components |
| --- | --- | --- |
| Check before shipping | 7 statements, viewable in the app | `Col`, `Text`, `ShipCheckFinding`, `ShipCheckCompare`, `ShipCheckFacts`, `ShipCheckCopy`, `ShipCheckReview` |
| Sample replay board | 4 statements, viewable in the app | `Col`, `Title`, `TokenChart`, `SessionTable` |
| Fleet chat answers | generated per answer | `FleetSummary`, `AgentCard`, `SessionCard`, `FleetAlert`, `TokenChart`, `TriageQueue`, `SessionTable`, `SpendChart`, … |
| Saved boards | model-authored programs, refreshed via `Query` | `LiveArtifactRenderer` over the same library |
- **Why Monid for this check.** The saved requirement is visual ("show the
  cancellation terms *before* checkout"). Both captures return the same refund
  sentence in extracted Markdown, so text alone cannot tell the approved page
  from the candidate — only the rendered placement can. Monid returned the
  screenshot, HTML and Markdown for each URL at $0.002 per capture, and the app
  binds the review to that exact hash-checked pair.
- **Honest limits.** The evidence screen draws one fixed snapshot pair (the
  program takes no model-generated content); the replay makes no provider
  request; **Copy fix request** copies text and sends nothing; no release is
  approved.

## Application-track fit

- **Usefulness:** a recurring morning job for anyone running several coding
  agents overnight — one evidence-backed queue of what needs attention, what it
  costs, and the next step (review, handoff, or a check before shipping).
- **Interface fit:** every answer is the right screen instead of a chat wall:
  the Morning Brief, a 7-statement OpenUI Lang evidence comparison with its
  program viewable in the app, a 4-statement OpenUI replay board, saved live
  OpenUI boards, token reports and handoffs.
- **UX polish:** credential-free live demo and `npm run demo`, 59-second
  captioned video, 53 passing tests, TypeScript and production build checks,
  keyboard/320 px browser verification (`scripts/verify-ship-check.mjs`),
  SHA-256-checked evidence pair, and explicit honest limits below.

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
npm run demo             # credential-free judge demo (FLEET_DEMO_MODE + Monid replay)
npm run monid -- discover "web scrape screenshot markdown"   # operator-only Monid API client
npm run dev              # Next.js dev server
npm test                 # triage, pricing, and data-tool tests
npm run typecheck        # TypeScript
npm run lint             # ESLint
npm run build            # production build
npm run seed:dashboard   # create the Morning Brief OpenUI dashboard
```

## Re-capturing evidence with Monid (optional, spends money)

The bundled demo never needs this. If you want to make a new capture pair, put
`MONID_API_KEY` in the ignored `.env.local` and use the operator-run client:

```bash
npm run monid -- discover "context.dev web scrape screenshot markdown"
npm run monid -- inspect <provider> <endpoint>
npm run monid -- capture <provider> <endpoint> --input-file capture-input.json --label approved --max-usd 0.01
# prints the listed price and exits without spending; re-run with --yes to pay and execute
```

The client refuses endpoints without a listed USD price, refuses runs above
`--max-usd`, refuses metered `PER_RESULT` pricing unless `--allow-metered` is
passed, never retries a paid run automatically, polls async runs to a
terminal status, checks the provider HTTP status, and writes raw results only
under the ignored `.data/monid-captures/` folder. Do not publish raw receipts
or keys; the app's replay stays bound to the exact recorded pair.

## Demo mode

Set `FLEET_DEMO_MODE=1` to run without live credentials or model calls.

`npm run demo` sets `FLEET_DEMO_MODE=1` and `FLEET_SHIP_CHECK_REPLAY=1` for
you. The sandbox has two sample snapshots. In a fresh browser profile:

1. Open [the sandbox](http://127.0.0.1:3000/?demo=1) and choose **Check
   preview** in Morning Brief to compare the two saved Monid captures.
2. Review the first flagged session, then **Save and mark reviewed**. Review
   one other session as a control.
3. Select **Advance to tomorrow**. The changed session returns for review;
   the unchanged session stays reviewed. Open the returned session to compare
   what you saw before with the new evidence.
4. Choose **Open sample board** and **Save sample board**. Reopen it from the
   brief to see the same OpenUI layout without a model call.

Reviews, notes, alerts, and the saved sample board stay in your browser.
The replay uses fictional data and doesn't start or control other agents.
See the [entry notes](docs/buildathon-entry-draft.md) and the
[1:55 demo](https://raw.githubusercontent.com/sameerbandaru/agent-fleet/main/demo/Agent-Fleet-Morning-Review.mp4).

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
- `FLEET_SHIP_CHECK_REPLAY=1` — expose the recorded Monid evidence pair in demo mode
- `DEMO_DAILY_TOKEN_BUDGET` — demo budget (defaults to 2,000,000)
- `NEXT_PUBLIC_SITE_URL` — public origin for Open Graph/Twitter preview URLs

Existing private installations must apply the [inspected-review migration](supabase/migrations/20261214135000_review_inspected_snapshot.sql) before using the new review action. The sandbox does not need a database.

## Security notes

- `THESYS_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are server-only env vars;
  never commit them or ship them to the browser.
- Supabase RLS scopes every table to its owner. The server uses the service-role
  key only after scoping queries to `FLEET_USER_ID`.
- Server Actions check origin and validate input; neither check authenticates a user. The live app still assumes one private owner. Do not expose live routes or real fleet data without adding authenticated workspace access.
- The interpreter route is read-only and time-bounded. Dashboard tools never
  receive message contents.
