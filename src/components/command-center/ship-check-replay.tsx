"use client";

import { defineComponent, Renderer } from "@openuidev/react-lang";
import { useId, useState, useSyncExternalStore } from "react";
import { z } from "zod/v4";
import { library } from "@/lib/library";
import { newShipCheckDecision, readShipCheckDecision, shipCheckDecisionKey } from "@/lib/ship-check-decision";
import { SHIP_CHECK_EVIDENCE } from "@/lib/ship-check-evidence";
import { SHIP_CHECK_FINDING, shipCheckProgram } from "@/lib/ship-check-program";
import styles from "./ship-check.module.css";

type ReviewState = "kept" | "fix-requested" | null;
const reviewKey = shipCheckDecisionKey(SHIP_CHECK_EVIDENCE.id);
const reviewEvent = "fleet-ship-check-review";

function readReview(): ReviewState {
  try {
    return readShipCheckDecision(localStorage.getItem(reviewKey), SHIP_CHECK_EVIDENCE.id)?.status ?? null;
  } catch {
    return null;
  }
}

function subscribeToReview(notify: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === reviewKey || event.key === null) notify();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(reviewEvent, notify);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(reviewEvent, notify);
  };
}

const emptyReview = () => null;
const subscribeToHydration = () => () => {};
const hydratedSnapshot = () => true;
const serverHydrationSnapshot = () => false;

function useReview() {
  return useSyncExternalStore(subscribeToReview, readReview, emptyReview);
}

// Image failures are shared by the comparison and its copy action. They live
// in memory only, so a reload retries the saved captures.
const failedPairs = new Set<string>();
const failureEvent = "fleet-ship-check-image-failure";

function subscribeToFailure(notify: () => void) {
  window.addEventListener(failureEvent, notify);
  return () => window.removeEventListener(failureEvent, notify);
}

function markFailed(pairId: string) {
  if (failedPairs.has(pairId)) return;
  failedPairs.add(pairId);
  window.dispatchEvent(new Event(failureEvent));
}

function useFailed(pairId: string) {
  return useSyncExternalStore(
    subscribeToFailure,
    () => failedPairs.has(pairId),
    () => false,
  );
}

const ShipCheckFinding = defineComponent({
  name: "ShipCheckFinding",
  description: "The review verdict and a one-line reason for the evidence pair.",
  props: z.object({ verdict: z.string(), detail: z.string() }),
  component: ({ props }) => (
    <div className={styles.finding}>
      <strong>{props.verdict}</strong>
      <span>{props.detail}</span>
    </div>
  ),
});

const ShipCheckCompare = defineComponent({
  name: "ShipCheckCompare",
  description: "Two saved Monid screenshot crops with a comparison slider, labeled approved reference and candidate.",
  props: z.object({
    pairId: z.string(),
    approvedLabel: z.string(),
    candidateLabel: z.string(),
    approvedImage: z.string(),
    candidateImage: z.string(),
    approvedAlt: z.string(),
    candidateAlt: z.string(),
  }),
  component: function ShipCheckCompareView({ props }) {
    const sliderId = useId();
    const [split, setSplit] = useState(50);
    const failed = useFailed(props.pairId);
    return (
      <div className={styles.compareBlock}>
        <div className={styles.labels}><span>{props.approvedLabel}</span><span>{props.candidateLabel}</span></div>
        <div className={styles.compare} aria-label="Approved and candidate screenshots">
          {/* The evidence uses a matching crop of both captures to preserve placement. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={props.candidateImage} alt={props.candidateAlt} onError={() => markFailed(props.pairId)} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.approved} src={props.approvedImage} alt={props.approvedAlt}
            onError={() => markFailed(props.pairId)} style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }} />
          {split > 0 && split < 100 && <span className={styles.divider} style={{ left: `${split}%` }} aria-hidden="true" />}
        </div>
        {failed && <p role="alert">A saved screenshot could not load. This review is incomplete.</p>}
        <div className={styles.controls}>
          <button className="outline" type="button" onClick={() => setSplit(100)}>Show approved</button>
          <label htmlFor={sliderId} className={styles.sliderLabel}>
            Compare screenshots
            <input id={sliderId} type="range" min={0} max={100} value={split}
              aria-valuetext={`${split}% approved, ${100 - split}% candidate`}
              onChange={(event) => setSplit(Number(event.target.value))} />
          </label>
          <button className="outline" type="button" onClick={() => setSplit(0)}>Show candidate</button>
        </div>
      </div>
    );
  },
});

const ShipCheckFacts = defineComponent({
  name: "ShipCheckFacts",
  description: "Where the same captured terms appear in each capture, the saved requirement, the captured sentence and the recorded Monid cost.",
  props: z.object({
    approvedPlacement: z.string(),
    candidatePlacement: z.string(),
    policy: z.string(),
    capturedTerms: z.string(),
    costUsd: z.number().optional(),
  }),
  component: ({ props }) => (
    <div className={styles.facts}>
      <dl className={styles.results}>
        <div><dt>Approved reference</dt><dd>{props.approvedPlacement}</dd></div>
        <div><dt>Candidate</dt><dd>{props.candidatePlacement}</dd></div>
      </dl>
      <p><strong>Saved requirement:</strong> {props.policy}</p>
      <p><strong>Captured terms:</strong> {props.capturedTerms}</p>
      <p><small>Matched crops from two Monid captures of sample pages. This review does not rerun Monid or approve a release. Recorded cost: {typeof props.costUsd === "number" ? `$${props.costUsd.toFixed(4)}` : "not reported"}.</small></p>
    </div>
  ),
});

const ShipCheckCopy = defineComponent({
  name: "ShipCheckCopy",
  description: "Copies the scoped fix request to the clipboard. Copying sends nothing.",
  props: z.object({ pairId: z.string(), request: z.string(), fallback: z.string() }),
  component: function ShipCheckCopyView({ props }) {
    const [copyStatus, setCopyStatus] = useState("");
    const failed = useFailed(props.pairId);
    async function copyFix() {
      try {
        await navigator.clipboard.writeText(props.request);
        setCopyStatus("Fix request copied.");
      } catch {
        setCopyStatus("Could not copy. Select and copy the fix request below.");
      }
    }
    return (
      <div className={styles.actionsBlock}>
        <button className="outline" type="button" disabled={failed} onClick={copyFix}>Copy fix request</button>
        <p role="status">{copyStatus}</p>
        {copyStatus.startsWith("Could not") && <p>{props.fallback}</p>}
      </div>
    );
  },
});

const ShipCheckReview = defineComponent({
  name: "ShipCheckReview",
  description: "Saves a human decision for this exact capture pair on this device: keep for later or mark needs fix.",
  props: z.object({ pairId: z.string() }),
  component: function ShipCheckReviewView({ props }) {
    const [saveStatus, setSaveStatus] = useState("");
    const review = useReview();
    const failed = useFailed(props.pairId);
    function saveReview(next: NonNullable<ReviewState>) {
      try {
        localStorage.setItem(reviewKey, JSON.stringify(newShipCheckDecision(props.pairId, next)));
        window.dispatchEvent(new Event(reviewEvent));
        setSaveStatus(next === "kept" ? "Saved to revisit later." : "Marked as needing a fix. Nothing was sent.");
      } catch {
        setSaveStatus("Could not save this review on this device.");
      }
    }
    return (
      <div className={styles.actionsBlock}>
        <div className={styles.reviewActions} role="group" aria-label="Save a decision on these captures">
          <button className="outline" type="button" aria-pressed={review === "kept"} onClick={() => saveReview("kept")}>Keep for later</button>
          <button className="outline" type="button" disabled={failed} aria-pressed={review === "fix-requested"}
            onClick={() => saveReview("fix-requested")}>Mark needs fix</button>
        </div>
        <p role="status">{saveStatus}</p>
        <small>Evidence pair: {props.pairId}</small>
      </div>
    );
  },
});

const shipCheckLibrary = library.extend!({
  components: {
    add: [ShipCheckFinding, ShipCheckCompare, ShipCheckFacts, ShipCheckCopy, ShipCheckReview],
  },
});

const program = shipCheckProgram();

export function ShipCheckReplay() {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const review = useReview();
  const hydrated = useSyncExternalStore(subscribeToHydration, hydratedSnapshot, serverHydrationSnapshot);

  return (
    <section className="box" aria-labelledby={panel + "-title"}>
      <h2 id={panel + "-title"}>Check before shipping</h2>
      {!open && <p><strong>Sample decision:</strong> {SHIP_CHECK_EVIDENCE.policy}</p>}
      {review && <p><strong>{review === "kept" ? "Saved for later" : "Marked as needing a fix"}</strong> · Saved on this device for these captures</p>}
      <button className="outline" type="button" disabled={!hydrated} aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
        {open ? "Close preview" : review ? "Revisit this preview" : "Check preview"}
      </button>
      <div id={panel}>
        {open && (
          <>
            <Renderer library={shipCheckLibrary} response={program} />
            <details className={styles.program}>
              <summary>OpenUI program · {program.split("\n").length} statements</summary>
              <pre>{program}</pre>
              <small>Rendered live by @openuidev/react-lang from this OpenUI Lang program. The five ShipCheck components only own the interactive controls.</small>
            </details>
          </>
        )}
      </div>
    </section>
  );
}

export { SHIP_CHECK_FINDING };
