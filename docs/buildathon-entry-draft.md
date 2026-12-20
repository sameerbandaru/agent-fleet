# Agent Fleet | Burn the Chat entry

**Track:** Application  
**Bonus:** Best Use of Monid  
**Repository:** https://github.com/sameerbandaru/agent-fleet  
**Live demo:** https://agent-fleet-ecru.vercel.app/?demo=1 (deployed with `FLEET_DEMO_MODE=1`, `FLEET_SHIP_CHECK_REPLAY=1`, `NEXT_PUBLIC_SITE_URL=https://agent-fleet-ecru.vercel.app`)  
**Entry demo video:** `demo/Agent-Fleet-Morning-Review.mp4` (1:55, 1080p/60; upload to YouTube or Loom and paste the public link here before submitting)  
**Captions:** `demo/Agent-Fleet-Morning-Review.srt`  
**Cover:** `demo/Agent-Fleet-Morning-Review.jpg`  
**22-second preview:** `demo/Agent-Fleet-Preview.mp4` (plus `demo/Agent-Fleet-Preview.webp`)

## Entry copy

**One line:** Agent Fleet turns overnight coding-agent activity into a Morning Brief — what changed, what needs a decision, and what needs fixing before release — where every answer is an OpenUI screen, not a wall of chat.

**Description:** I built Agent Fleet for people who leave several coding agents running overnight. The Morning Brief shows what changed and why each item needs a look. Review a session, save your reasoning, or copy a handoff without typing a prompt — boards and comparisons are rendered with OpenUI.

In **Check before shipping**, Monid captured two versions of a sample checkout ($0.002 each, $0.004 total). Both contain the same refund sentence, but the candidate moved it below **Confirm booking**. OpenUI renders an interactive screenshot comparison from a 7-statement OpenUI Lang program (with a viewer for the exact program), so the reviewer sees what moved, copies a fix request, and marks the exact capture pair as needing a fix. The repo includes the operator-run Monid API client (`scripts/monid-capture.mjs`, spend-capped and never called by the app). The demo replays those two real Monid captures; it does not run tests, verify private code, or approve a release.

## Why it fits the rubric

- **Usefulness:** a recurring morning job for anyone running multiple coding agents — one queue of what needs attention, with evidence and a next step.
- **Interface fit:** every answer is the right screen: Morning Brief, the Monid evidence comparison (a 7-statement OpenUI Lang program composed from `Col`, `Text` and five registered `ShipCheck*` components, with an in-app OpenUI program viewer), saved live boards, token reports, handoffs.
- **UX polish:** credential-free `npm run demo`, a 1:55 captioned demo, SHA-256-checked evidence pair, device-local review state, and a 320 px-checked layout.

## Ready-to-post social copy

> I built Agent Fleet for @openuidev's #BurnTheChat: a Morning Brief for overnight coding agents, with a Check before shipping screen that compares two real Monid captures of a page and shows when the same words moved below the button. Every answer is an OpenUI screen, not a chat wall.
>
> Try it: https://agent-fleet-ecru.vercel.app/?demo=1
> Repo + 1:55 demo: https://github.com/sameerbandaru/agent-fleet

(Attach the 1:55 demo video or link it. Post publicly on X or LinkedIn and tag @openuidev.)

## Submit checklist (account-bound)

- [x] Deploy the demo to Vercel with `FLEET_DEMO_MODE=1`, `FLEET_SHIP_CHECK_REPLAY=1`, and `NEXT_PUBLIC_SITE_URL=https://agent-fleet-ecru.vercel.app`; `/?demo=1` → **Check preview** loads both screenshots and both `/api/ship-check/*` routes return 200.
- [ ] Upload `demo/Agent-Fleet-Morning-Review.mp4` to YouTube (unlisted or public) or Loom and paste the link in the entry.
- [ ] Save the entry on burnthechat.com with the repo link, live demo link, video link, Application track and **Best Use of Monid** selected.
- [ ] Publish the public X/LinkedIn post tagging @openuidev with the project link and live demo link.
- [ ] Confirm the repo link on the entry resolves to the pushed `main` that contains `demo/ship-check/evidence/`, the OpenUI program viewer, the Monid operator client and the 1:55 demo.
- [ ] Entry edits close Dec 20 at 11:59 p.m. Pacific (Dec 21 at 1:29 p.m. IST). Only a new repo or package link requires a new social post when editing an existing entry.

## Facts the demo must keep honest

- Show sample pages and captured evidence only. Do not record secrets, private sessions or billing account details.
- Show the screenshot comparison and its controls in the running app. Do not imply that opening the replay calls Monid. There is no live capture of the corrected page.
- The [official buildathon rules](https://www.burnthechat.com/#rules) judge the Application track on usefulness, interface fit and UX polish (1–5 each, equal weight). They require a demo video of about one minute; a live app link is optional.
