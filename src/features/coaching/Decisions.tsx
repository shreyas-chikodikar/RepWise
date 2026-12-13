import { useState } from "react";
import { Link } from "react-router";
import { readingDate } from "../../domain/body";
import type { Version } from "../../data/database";
import {
  type Advice,
  type Targets,
  type Evidence,
  type Reply,
  changed,
  displayRange,
  nutrients,
  labels,
  type Nutrient,
  nextReview,
} from "../../domain/coaching";
import { Button, Card } from "../../shared/Actions";
import { Choice } from "../../shared/Fields";
import { Overlay } from "../../shared/Overlay";
import type { ReviewAction } from "../../domain/reviewExport";

export type Commit = (action: ReviewAction, version: Version) => Promise<void>;

export function Comparison({
  before,
  reply,
  evidence,
  limitedCoverage,
  decision,
}: {
  before: Targets;
  reply: Reply;
  evidence: Evidence;
  limitedCoverage: boolean;
  decision?: Advice["decision"];
}) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3">
      <div>
        <h3 className="font-bold">Recommendation · {reply.recommendation}</h3>
        <p className="mt-1 whitespace-pre-wrap text-muted">{reply.reason}</p>
      </div>
      <div>
        {limitedCoverage && reply.recommendation === "change" && (
          <p className="mb-3 rounded-control bg-canvas p-3 text-label text-warning">
            Limited evidence for a change. This review lacks consistent adherence or three weigh-ins
            in each of the last two weeks.
          </p>
        )}
        <h3 className="font-bold">Cited evidence</h3>
        <ul className="mt-2 grid gap-2">
          {reply.evidence.map((id) => (
            <li className="rounded-control bg-canvas p-3 text-label" key={id}>
              <strong className="text-aqua">{id}</strong> · {evidence[id]}
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h3 className="font-bold">Training advice</h3>
        <p className="mt-1 whitespace-pre-wrap text-muted">{reply.trainingAdvice}</p>
        <p className="mt-2 text-label">Suggested follow-up in {reply.nextReviewDays} days</p>
      </div>
      <dl>
        {nutrients.map((n) => (
          <div className="border-t border-divider py-2" key={n}>
            <dt className="font-semibold">
              {labels[n]}
              {!changed(before, reply, n)
                ? " · Unchanged"
                : decision
                  ? decision.accepted.includes(n)
                    ? " · Accepted"
                    : " · Declined"
                  : ""}
            </dt>
            <dd className="mt-1 grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2 tabular-nums">
              <div>
                <span className="block text-label text-muted">
                  {decision ? "Previous" : "At review"}
                </span>
                {displayRange(before, n)}
              </div>
              <div>
                <span className="block text-label text-muted">Suggested</span>
                <span className="text-aqua">{displayRange(reply, n)}</span>
              </div>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
function Decide({
  item,
  version,
  commit,
  busy,
}: {
  item: Advice;
  version: Version;
  commit: Commit;
  busy: boolean;
}) {
  const [selected, set] = useState<Nutrient[]>([]);
  const [confirm, show] = useState<Version>();
  const [error, fail] = useState("");
  const changes = nutrients.filter((n) => changed(item.before, item.reply, n));
  async function decide() {
    if (!confirm) return;
    try {
      await commit(
        { type: "decide", exportId: item.request.exportId, accepted: selected },
        confirm,
      );
      show(undefined);
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return (
    <div className="grid grid-cols-1 gap-2">
      {changes.length > 0 && (
        <fieldset>
          <legend className="font-bold">Choose changes to accept</legend>
          {changes.map((n) => (
            <Choice
              key={n}
              label={`${labels[n]} · ${displayRange(item.reply, n)}`}
              checked={selected.includes(n)}
              onChange={(e) =>
                set(e.target.checked ? [...selected, n] : selected.filter((k) => k !== n))
              }
            />
          ))}
          <p className="text-label text-muted">Unchecked changes will be declined.</p>
        </fieldset>
      )}
      <Button
        disabled={busy}
        onClick={() => {
          fail("");
          show(version);
        }}
      >
        {selected.length ? "Review selected changes" : "Keep current targets"}
      </Button>
      {confirm && (
        <Overlay
          title="Confirm daily targets"
          onDismiss={() => {
            if (!busy) show(undefined);
          }}
        >
          <div className="grid grid-cols-1 gap-3">
            <p>These daily ranges take effect today. Your workout templates stay unchanged.</p>
            {nutrients.map((n) => (
              <p key={n} className="flex flex-wrap justify-between gap-2">
                {labels[n]}
                <strong className={selected.includes(n) ? "text-aqua" : ""}>
                  {displayRange(selected.includes(n) ? item.reply : item.before, n)}
                </strong>
              </p>
            ))}
            {error && (
              <p role="alert" className="text-error">
                {error}
              </p>
            )}
            <Button onClick={decide} disabled={busy}>
              Confirm decision
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => show(undefined)}>
              Cancel
            </Button>
          </div>
        </Overlay>
      )}
    </div>
  );
}

export function History({
  items,
  active,
  version,
  commit,
  busy,
}: {
  items: Advice[];
  active: boolean;
  version: Version;
  commit: Commit;
  busy: boolean;
}) {
  return (
    <Card className="mt-3">
      <h2 className="text-title">Review and target history</h2>
      {!items.length && (
        <p className="mt-2 text-muted">Saved advice and target decisions will appear here.</p>
      )}
      {items
        .slice()
        .reverse()
        .map((a, i) => {
          const canDecide = !i && !active && !a.decision;
          return (
            <details
              className="mt-3 border-t border-divider pt-2"
              key={a.request.exportId}
              open={!i && !active}
            >
              <summary className="min-h-touch cursor-pointer py-2 font-semibold">
                {a.request.kind} · {readingDate(a.savedDay)}
                <span className="mt-1 block text-label text-aqua">
                  {a.decision
                    ? `${a.decision.accepted.length ? "Targets updated" : "Targets kept"} · ${readingDate(a.decision.effectiveDay)}`
                    : canDecide
                      ? "Awaiting your decision"
                      : "Advice only"}
                </span>
              </summary>
              <div className="mt-2 grid grid-cols-1 gap-3">
                <p className="text-label text-muted">
                  {readingDate(a.request.startDate)} – {readingDate(a.request.endDate)} · Adherence{" "}
                  {a.request.adherence.toLowerCase()} · Next review {readingDate(nextReview(a))}
                </p>
                <Comparison {...a} />
                {canDecide && <Decide item={a} version={version} commit={commit} busy={busy} />}
                <p className="text-label text-muted">
                  Workout changes require a separate template edit.
                </p>
                <Link
                  to="/train/templates"
                  className="inline-flex min-h-touch items-center font-semibold text-aqua"
                >
                  View workout templates
                </Link>
              </div>
            </details>
          );
        })}
    </Card>
  );
}
