# Check before shipping: evidence spike

This is a local experiment, not a production feature or a Monid capture. Run from the repository root with Chrome and Playwright installed (verified with local Playwright 1.66.0, not a project dependency):

    # In a fresh disposable checkout only, with Chrome installed:
    npm ci
    npm install --no-save --package-lock=false --ignore-scripts playwright@1.66.0
    node scripts/ship-check.mjs

Open .data/ship-check-local/results.json and compare the full-page PNGs with the extracted text at 390 and 1280 pixels. All pages are synthetic. The checkout button is disabled. The approved and corrected pages show the refund sentence above Confirm booking. The candidate moves the same sentence to the footer. The missing page omits it. Search alone cannot distinguish the first two. The local script measures the fixture elements directly; extracted order is a separate observation. These are not claims about another website.

## Live test, only after permission

1. The owner creates a [Monid key](https://app.monid.ai/access/api-keys) and sets MONID_API_KEY in the ignored .env.local. Never paste keys into chat, commit them or expose them to the browser.
2. With permission, publish only approved.html and candidate.html from demo/ship-check on an approved HTTPS static host. Never publish the app, repository or session data for this test. Validate both public URLs manually. Do not use signed, internal or authenticated links.
3. From a server-only process, use the [API overview](https://docs.monid.ai/api/overview.html) to discover [Context.dev](https://monid.ai/tools/context-dev) /web/scrape, then [inspect](https://docs.monid.ai/api/inspect.html) the returned provider and endpoint. Confirm exact parameters for screenshot plus Markdown and optionally HTML, and verify output limits, per-call cost and budget. Stop if unavailable, unpriced, or above the approved cap. A price per credit is not a price per capture.
4. Only after explicit spend approval, [run](https://docs.monid.ai/api/run.html) once per approved URL. Record each run ID against the decision revision and URL. Poll asynchronous runs by ID. No automatic paid retry. Check provider HTTP status, payload and usable screenshot even after a completed run. Reconcile [reported costs](https://docs.monid.ai/api/runs.html) by exact ID. Null cost is unknown, not free.
5. Compare readable captures with local ground truth. If the CTA or terms are clipped, ambiguous, or text order disagrees with pixels, report placement unverified. Text missing from extraction does not prove page absence. Require human visual confirmation. Repeat for reliability or test a corrected candidate only within explicit approval. No go if results, comparable screenshots or actual cost cannot be verified.

If the test passes, open a single comparison from Morning Brief or its Decision Card. Bind approval to the decision revision and exact capture pair. Recheck on edits. Do not let model-generated output trigger paid calls. Copying a fix request should not send it anywhere.


## Operator client

[`scripts/monid-capture.mjs`](../scripts/monid-capture.mjs) is the operator-run
Monid API client (`npm run monid -- ...`). It wraps `POST /v1/discover`,
`POST /v1/inspect`, `POST /v1/run`, `GET /v1/runs/:runId` and `GET /v1/runs`.
`capture` inspects the endpoint first, refuses an unpriced endpoint or a price
above `--max-usd`, requires `--yes` before spending, polls async runs to a
terminal status, checks `providerResponse.httpStatus`, never retries a paid run
automatically, and writes raw results only under `.data/monid-captures/`. It is
never called by the app and is not needed for the credential-free replay.

## Verified local replay

The two approved Monid runs cost $0.002 each ($0.004 reported total). Both returned usable 1920 x 1080 PNG, HTML and Markdown. The same refund sentence appears above Confirm booking in the approved capture and in the footer below it in the candidate. There is no live capture of the corrected fixture. The local replay does not make additional provider requests.

Start Agent Fleet bound to localhost with FLEET_DEMO_MODE=1 and FLEET_SHIP_CHECK_REPLAY=1, then open /?demo=1 and choose **Check preview** in Morning Brief. Replay uses the two sanitized PNG excerpts in demo/ship-check/evidence/ (approved-review.png and candidate-review.png). No Monid key is necessary. The raw provider responses and receipts remain in the ignored .data folder. Both crops use x=680, y=20, width=560, height=560 of their matching original. The server accepts only the exact recorded pair; if either file is absent or changed, the replay entry is hidden and that image route fails closed. Reuse this evidence locally, not as a promise about any other URL or checkout. There is no paid API route or policy approval action in the replay.
