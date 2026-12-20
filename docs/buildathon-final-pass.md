# Agent Fleet buildathon final pass

## Pass 1: close the preview-review loop

Goal: use Morning Brief to notice a real issue, inspect one exact evidence pair, copy a fix, and leave a human decision that can be revisited. The two Monid runs used synthetic checkout pages only. They cost $0.004 total; both captures show the same cancellation wording, but in different positions. They demonstrate what appeared on two pages, not what a private repository did or whether a later fix shipped.

- Preview: http://127.0.0.1:8357/?demo=1 (local only). Enable FLEET_DEMO_MODE and FLEET_SHIP_CHECK_REPLAY; the exact saved PNG pair is required.
- UI and review continuity: same Astra review specialist.
- Evidence and validation: same Astra fixture specialist tests desktop and 320px independently.
- Submission draft and timed demo: same Astra provider specialist drafts privately; no submission.
- Lead: immutable pair-scoped decision contract, documentation, gates and handoff.

Initial proof verified: two approved synthetic static pages, USD $0.002 per capture charged by Monid. An unknown supplied evidence role returned 404. Previous replay passed 50 tests, TypeScript, scoped lint and keyboard/clipboard review at 320px. New decision and revisit checks are in progress. A replay does not run Monid. No deployment, commit, push or additional spend in this pass.

Next decision: review functional and visual evidence, then either fix the most important remaining demo friction or stop on a clean result. Do not add speculative features to meet a clock.


## Pass 1 complete and independently reviewed

- Morning Brief now offers Check preview and a saved on-this-device decision for this exact image pair. Copy fix request only copies. Mark needs fix, Keep for later and Revisit this preview do not rerun Monid, approve a release or pretend a corrected preview was captured.
- Both 560 x 560 excerpts are bundled under demo/ship-check/evidence with verified hashes. No secrets, raw receipts or real Fleet data are needed for local reviewer replay. The README puts the credential-free start first.
- Two decision contract tests: round trip and wrong-pair rejection; malformed and misleading stored values are ignored. Final local TypeScript, scoped lint, diff check and all 52 tests passed.
- Independent real Chrome: 320 px and 1366 px (plus independent root 320/1280) loaded exact captures, used the comparison with keyboard and buttons, copied the scoped fix, saved and revisited after reload, switched decision, and rejected a stale pair. No horizontal overflow, page errors, Monid requests or server mutations. Screenshot proof captured. The existing shell attempts a jsDelivr asset; test blocked it and replay worked.
- Submission draft and 60-second script are in docs/buildathon-entry-draft.md. The last beat states that the fix still needs a new check. Recording is being assembled from actual preview frames. Do not submit a repository link pointing at a revision that omits this work.

## Pass 2: reproducibility and production gate

A fresh Windows build copy was aborted before npm install because C: reached zero free bytes. Only its disposable work folder was removed. Recorder approved a pause; verified local preview process was stopped and only its generated Turbopack dev cache removed, restoring about 825 MB for video and handoff. No unrelated data was cleared. Root prepared a sanitized source archive and delegated cloud production build. No build success is claimed here yet.

Hold the verified UI for recording. Next useful evidence: cloud production build and no-key replay from the sanitized handoff, completion of reviewed video, then approval before any commit/push/post/submission. No extra captures, feature scope or spend planned.

## Recording complete

- Final demo: demo/Agent-Fleet-Morning-Review.mp4 (1:55, 1080p/60, H.264/AAC) with captions in demo/Agent-Fleet-Morning-Review.srt and cover in demo/Agent-Fleet-Morning-Review.jpg.
- 22-second preview: demo/Agent-Fleet-Preview.mp4 and demo/Agent-Fleet-Preview.webp.
- The earlier 59-second Check before shipping recording and the older 1:53 walkthrough were replaced and removed.
- Windows localhost preview remains stopped. Clean production verification on the cloud is pending. The video is for private Library delivery only; no public upload or posting, deployment, new destination submission, commit or push.

## Clean production verification complete

A clean sanitized cloud checkout passed npm ci, Next.js 16.5.1 production build and TypeScript on Node 24.24. Standalone served /?demo=1 with HTTP 200, and both saved image routes returned HTTP 200 image/png/no-store with exact expected SHA-256 hashes. Both PNGs were included in the standalone trace. The cloud tsx wrapper could not open its Unix pipe (EPERM); invoking the same suite directly with node --import tsx --test src/lib/*.test.ts passed all 52 tests. Windows npm test also passed 52/52. No provider keys or additional credits were needed.
