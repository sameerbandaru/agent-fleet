"use client";

import { defineComponent, Renderer } from "@openuidev/react-lang";
import { useId, useState, useSyncExternalStore } from "react";
import { z } from "zod/v4";
import { library } from "@/lib/library";
import { newShipCheckDecision, readShipCheckDecision, shipCheckDecisionKey } from "@/lib/ship-check-decision";
import { SHIP_CHECK_EVIDENCE } from "@/lib/ship-check-evidence";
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

function EvidenceComparison() {
  const { id, policy, capturedTerms, shots, totalCostUsd } = SHIP_CHECK_EVIDENCE;
  const sliderId = useId();
  const [split, setSplit] = useState(50);
  const [copyStatus, setCopyStatus] = useState("");
  const [failed, setFailed] = useState(false);
  const [saveStatus, setSaveStatus] = useState("");
  const review = useReview();

  function saveReview(next: NonNullable<ReviewState>) {
    try {
      localStorage.setItem(reviewKey, JSON.stringify(newShipCheckDecision(id, next)));
      window.dispatchEvent(new Event(reviewEvent));
      setSaveStatus(next === "kept" ? "Saved to revisit later." : "Marked as needing a fix. Nothing was sent.");
    } catch {
      setSaveStatus("Could not save this review on this device.");
    }
  }

  async function copyFix() {
    const request = `Move the cancellation terms above Confirm booking. Keep the existing cancellation wording unchanged. The candidate screenshot shows the terms in the footer. Check the new preview before shipping.`;
    try {
      await navigator.clipboard.writeText(request);
      setCopyStatus("Fix request copied.");
    } catch {
      setCopyStatus("Could not copy. Select and copy the fix request below.");
    }
  }

  return (
    <div className={styles.evidence}>
      <div className={styles.finding}>
        <strong>Needs a fix</strong>
        <span>The terms are present, but the candidate puts them below the Confirm booking button.</span>
      </div>
      <div className={styles.labels}><span>Approved reference</span><span>Candidate</span></div>
      <div className={styles.compare} aria-label="Approved and candidate screenshots">
        {/* The evidence uses a matching crop of both captures to preserve placement. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={shots.candidate.image} alt={shots.candidate.alt} onError={() => setFailed(true)} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={styles.approved} src={shots.approved.image} alt={shots.approved.alt}
          onError={() => setFailed(true)} style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }} />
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
      <dl className={styles.results}>
        <div><dt>Approved reference</dt><dd>{shots.approved.placement}</dd></div>
        <div><dt>Candidate</dt><dd>{shots.candidate.placement}</dd></div>
      </dl>
      <p><strong>Saved requirement:</strong> {policy}</p>
      <p><strong>Captured terms:</strong> {capturedTerms}</p>
      <p><small>Matched crops from two Monid captures of sample pages. This review does not rerun Monid or approve a release. Recorded cost: {typeof totalCostUsd === "number" ? `$${totalCostUsd.toFixed(4)}` : "not reported"}.</small></p>
      <button className="outline" type="button" disabled={failed} onClick={copyFix}>Copy fix request</button>
      <p role="status">{copyStatus}</p>
      {copyStatus.startsWith("Could not") && <p>Move the existing cancellation terms above Confirm booking, keep the wording unchanged, and check the new preview.</p>}
      <div className={styles.reviewActions} role="group" aria-label="Save a decision on these captures">
        <button className="outline" type="button" aria-pressed={review === "kept"} onClick={() => saveReview("kept")}>Keep for later</button>
        <button className="outline" type="button" disabled={failed} aria-pressed={review === "fix-requested"}
          onClick={() => saveReview("fix-requested")}>Mark needs fix</button>
      </div>
      <p role="status">{saveStatus}</p>
      <small>Evidence pair: {id}</small>
    </div>
  );
}

const ShippingEvidence = defineComponent({
  name: "ShippingEvidence",
  description: "A fixed snapshot comparison of two saved checkout captures.",
  props: z.object({ pairId: z.string() }),
  component: ({ props }) => props.pairId === SHIP_CHECK_EVIDENCE.id ? <EvidenceComparison /> : null,
});

const shipCheckLibrary = library.extend!({
  components: { add: [ShippingEvidence] },
});

export function ShipCheckReplay() {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const review = useReview();
  const hydrated = useSyncExternalStore(subscribeToHydration, hydratedSnapshot, serverHydrationSnapshot);

  return (
    <section className="box" aria-labelledby={panel + "-title"}>
      <h2 id={panel + "-title"}>Check before shipping</h2>
      <p><strong>Sample decision:</strong> Show cancellation terms before checkout.</p>
      {review && <p><strong>{review === "kept" ? "Saved for later" : "Marked as needing a fix"}</strong> · Saved on this device for these captures</p>}
      <button className="outline" type="button" disabled={!hydrated} aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
        {open ? "Close preview" : review ? "Revisit this preview" : "Check preview"}
      </button>
      <div id={panel}>
        {open && <Renderer library={shipCheckLibrary}
          response={`root = ShippingEvidence(${JSON.stringify(SHIP_CHECK_EVIDENCE.id)})`} />}
      </div>
    </section>
  );
}

