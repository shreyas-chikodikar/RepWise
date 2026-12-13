import type { ReactNode } from "react";
import { readingDate } from "../../domain/body";
import {
  type Coaching,
  currentTargets,
  displayRange,
  labels,
  nutrients,
  nextReview,
} from "../../domain/coaching";
import { Card } from "../../shared/Actions";

export function TargetCard({ coaching, children }: { coaching?: Coaching; children?: ReactNode }) {
  const current = currentTargets(coaching);
  const last = coaching?.history.at(-1);
  const since = coaching?.history
    .slice()
    .reverse()
    .find((a) => a.decision?.accepted.length)?.decision?.effectiveDay;
  return (
    <Card className="mt-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-title">Daily targets</h2>
        <p className="text-label text-muted">
          {since ? `From ${readingDate(since)}` : "Programme baseline"}
        </p>
      </div>
      <dl className="my-3 grid grid-cols-1 gap-1 @min-[30rem]:grid-cols-3 @min-[30rem]:gap-3">
        {nutrients.map((n) => (
          <div
            key={n}
            className="flex flex-wrap items-baseline justify-between gap-x-2 @min-[30rem]:block"
          >
            <dt className="text-label text-muted">{labels[n]}</dt>
            <dd className="font-display text-title font-extrabold [overflow-wrap:anywhere] text-aqua tabular-nums">
              {displayRange(current, n)}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-label text-muted">
        Goal · Gain 0.1–0.2 kg per week. Actual intake is unknown.
      </p>
      {last && (
        <p className="mt-2 text-label">Suggested next review · {readingDate(nextReview(last))}</p>
      )}
      {children}
    </Card>
  );
}
