import { ArrowRight, CheckCircle2, CircleAlert } from "lucide-react";
import type { TriageItem } from "@/lib/triage-rules";

export function ReviewHero({
  item,
  onReview,
  pendingCount,
}: {
  item?: TriageItem;
  onReview: () => void;
  pendingCount: number;
}) {
  const reason = item?.reasons.find((entry) => entry.severity === item?.severity) ?? item?.reasons[0];
  const Icon = item ? CircleAlert : CheckCircle2;

  return (
    <section className={item ? "review-hero" : "review-hero clear"} aria-labelledby="review-hero-title">
      <div className="review-hero-icon"><Icon aria-hidden="true" /></div>
      <div className="review-hero-body">
        <div className="review-hero-label">
          {item ? "Start here" : "Review inbox"}
          {item && <span>{pendingCount} to review</span>}
        </div>
        <h2 id="review-hero-title">{item?.title ?? "You're caught up"}</h2>
        {item ? (
          <>
            <p><strong>{reason?.title ?? "Needs attention"}</strong>{reason?.detail && <> · {reason.detail}</>}</p>
            <small>{[item.severity + " priority", item.provider, item.status].filter(Boolean).join(" · ")}</small>
          </>
        ) : (
          <p>No outstanding reviews. Check recent activity for anything you want to revisit.</p>
        )}
      </div>
      {item && <button type="button" className="primary" onClick={onReview}>{item.sessionId ? "Review session" : "Inspect alert"} <ArrowRight aria-hidden="true" /></button>}
    </section>
  );
}
