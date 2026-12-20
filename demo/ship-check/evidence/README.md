# Screenshot evidence

These are the two matched 560 x 560 crops from the Dec 15, 2026 live Monid
capture of the synthetic Cedar Bay checkout pages under `demo/ship-check`.

## Capture record

| Field | Value |
| --- | --- |
| Provider | Monid API (`https://api.monid.ai`), Context.dev `/web/scrape` via Monid |
| Captures | 2 runs: approved reference and candidate |
| Reported cost | USD $0.002 per capture · $0.004 total |
| Returned | usable 1920 x 1080 PNG, HTML and Markdown per capture |
| Crop | x=680, y=20, width=560, height=560 in both originals |
| Captured terms | "Cancel by 6 PM on 18 December for a full refund." |
| Approved placement | above Confirm booking |
| Candidate placement | in the footer, below Confirm booking |
| Approved SHA-256 | `55ef13b997dbdd302d5ea0da849efa1000e6166c5c588565aa0303252f9e8e29` |
| Candidate SHA-256 | `3d2ed758911ba4dfce093616e5ce5106c258233b3914c8692b6ed87aa5c00f72` |

The operator-run client that talks to Monid is
[`scripts/monid-capture.mjs`](../../../scripts/monid-capture.mjs)
(`npm run monid -- ...`). It is never called by the app, requires `--yes`
before spending, refuses unpriced endpoints or prices above its USD cap, and
never retries a paid run automatically. Raw provider responses and run
receipts are not published; the recorded run IDs stay with the operator.

These images contain no real customer or Fleet information. They are bundled
so the demo can run with no Monid key, no network capture, and no additional
spend. The local replay route checks each image by SHA-256, and the server
accepts only the exact recorded pair:

- approved-review.png: 55ef13b997dbdd302d5ea0da849efa1000e6166c5c588565aa0303252f9e8e29
- candidate-review.png: 3d2ed758911ba4dfce093616e5ce5106c258233b3914c8692b6ed87aa5c00f72

Do not bundle raw provider responses, run receipts, credentials, account links,
or screenshots of real checkout pages.
