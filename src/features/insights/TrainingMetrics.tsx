import { useState } from "react";
import type { Trend } from "../../domain/progression";
import type { TrainingReport } from "../../domain/training";
import { Card } from "../../shared/Actions";
import { Segments } from "../../shared/Fields";

function WeeklySets({ report }: { report: TrainingReport }) {
  const [selected, select] = useState("");
  const muscle = selected || [...report.volume].sort((a, b) => b.direct - a.direct)[0]?.muscle;
  return (
    <details className="border-t border-divider">
      <summary className="min-h-touch cursor-pointer py-3 font-semibold text-aqua">
        Weekly sets
      </summary>
      <label className="mb-3 flex flex-wrap items-center justify-between gap-2 text-label font-semibold">
        Muscle group
        <select
          className="min-w-0 max-w-full rounded-control bg-raised px-3"
          value={muscle}
          onChange={(event) => select(event.target.value)}
        >
          {report.volume.map((row) => (
            <option key={row.muscle}>{row.muscle}</option>
          ))}
        </select>
      </label>
      <p className="mb-2 text-label text-muted">
        Weeks start on Monday. The first row includes this week so far.
      </p>
      <table className="w-full table-fixed text-right text-label tabular-nums">
        <caption className="sr-only">Weekly working sets for {muscle}</caption>
        <thead>
          <tr>
            <th className="w-2/5 text-left">Week of</th>
            <th>Direct</th>
            <th>Indirect</th>
          </tr>
        </thead>
        <tbody>
          {report.weeks.map((week) => {
            const row = week.volume.find((r) => r.muscle === muscle);
            return (
              <tr key={week.start} className="border-t border-divider">
                <th scope="row" className="py-2 text-left font-medium">
                  {week.start}
                </th>
                <td>{row?.direct}</td>
                <td>{row?.indirect}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </details>
  );
}

export function MuscleSets({ report }: { report: TrainingReport }) {
  const [view, choose] = useState<"Direct" | "Indirect">("Direct");
  const field = view === "Direct" ? "direct" : "indirect";
  const rows = [...report.volume].sort((a, b) => b[field] - a[field]);
  const max = Math.max(1, ...rows.map((row) => row[field]));
  const top = rows.filter((r) => r[field] > 0).slice(0, 4);
  function bars(group: typeof rows) {
    return (
      <ul className="grid gap-3">
        {group.map((row) => (
          <li
            key={row.muscle}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 @min-[19rem]/bars:grid-cols-[6rem_minmax(0,1fr)_auto]"
          >
            <span>{row.muscle}</span>
            <div
              aria-hidden="true"
              className="col-span-2 row-start-2 h-2.5 overflow-hidden rounded-sm bg-raised @min-[19rem]/bars:col-span-1 @min-[19rem]/bars:row-start-auto"
            >
              <div
                className={
                  view === "Direct" ? "h-full rounded-sm bg-aqua" : "h-full rounded-sm bg-info"
                }
                style={{ width: `${(row[field] / max) * 100}%` }}
              />
            </div>
            <strong className="min-w-[2ch] text-right tabular-nums">
              {row[field]}
              <span className="sr-only"> {field} sets</span>
            </strong>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <Card className="@container/bars grid grid-cols-1 gap-3">
      <h2 className="text-title">Sets by muscle</h2>
      <Segments
        label="Set type"
        options={["Direct", "Indirect"] as const}
        value={view}
        onChange={choose}
      />
      <p className="text-label text-muted">
        Total across {report.sessions.length}{" "}
        {report.sessions.length === 1 ? "workout" : "workouts"} ·{" "}
        {view === "Direct" ? "Primary muscle only" : "Each secondary muscle counts separately"}
      </p>
      {top.length ? bars(top) : <p>No {field} sets recorded.</p>}
      <details>
        <summary className="min-h-touch cursor-pointer py-3 font-semibold text-aqua">
          All muscle groups
        </summary>
        {bars(rows.slice(top.length))}
        <p className="mt-3 text-label text-muted">
          Bars scale to the largest count shown. A set counts once for its primary muscle and once
          for each secondary muscle. Both sides count as one set.
        </p>
      </details>
      {report.weeks.length > 1 && <WeeklySets report={report} />}
      {report.unmapped > 0 && (
        <p className="text-label text-muted">{report.unmapped} sets lack muscle details.</p>
      )}
    </Card>
  );
}

export function Effort({ report: { sets, effort } }: { report: TrainingReport }) {
  return (
    <Card className="grid gap-2">
      <h2 className="text-title">Effort</h2>
      <p className="text-muted">Reps in reserve (RIR)</p>
      {effort.average === null ? (
        <p>No exact RIR reports yet.</p>
      ) : (
        <div className="flex flex-wrap items-baseline gap-x-2">
          <strong className="font-display text-screen text-aqua tabular-nums">
            {effort.average.toFixed(1)}
          </strong>{" "}
          average RIR
        </div>
      )}
      <p>
        {effort.exact} of {sets} working sets with exact RIR
      </p>
      <div className="h-2 overflow-hidden rounded-full bg-raised" aria-hidden="true">
        <div
          className="h-full rounded-full bg-aqua"
          style={{ width: `${sets ? (effort.exact / sets) * 100 : 0}%` }}
        />
      </div>
      <p className="text-label text-muted">
        5+ · {effort.bounded} &nbsp; Unsure · {effort.unsure} &nbsp; Missing · {effort.missing}
      </p>
      <p className="text-label text-muted">Only exact answers from 0 to 4 enter the average.</p>
    </Card>
  );
}

export function Recovery({
  report: { checks, sore, sessions },
  trends,
}: {
  report: TrainingReport;
  trends: Trend[];
}) {
  const declining = new Set(
    trends.filter((t) => t.pattern?.kind === "decline").map((t) => t.first.exerciseId),
  );
  const flags = trends.filter((t) => t.pattern && t.pattern.kind !== "dip");
  const labels = [
    ["Sleep", checks.sleep],
    ["Energy", checks.energy],
    ["Soreness", checks.soreness],
  ] as const;
  return (
    <Card className="grid grid-cols-1 gap-3">
      <h2 className="text-title">Recovery</h2>
      <p className="text-label text-muted">
        {sessions.length === 1
          ? "Check-in for this workout"
          : `Check-ins across ${sessions.length} workouts`}
      </p>
      <dl className="grid gap-3">
        {labels.map(([label, row]) => {
          const responses = Object.entries(row).filter(([, count]) => count > 0);
          const answered = responses.reduce((sum, [, count]) => sum + count, 0);
          return (
            <div
              key={label}
              className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1"
            >
              <dt>{label}</dt>
              <dd className="min-w-0 text-end">
                {answered ? (
                  <span className="font-semibold text-aqua">
                    {responses
                      .map(([value, count]) => (answered === 1 ? value : `${value} × ${count}`))
                      .join(" · ")}
                  </span>
                ) : (
                  <span className="text-muted">No answers</span>
                )}
                {sessions.length > 1 && answered > 0 && (
                  <span className="block text-label text-muted">
                    Answered in {answered} of {sessions.length} workouts
                  </span>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
      {sore.length > 0 && <p>Reported soreness · {sore.join(", ")}</p>}
      {declining.size > 1 && (
        <p className="font-medium text-warning">
          {declining.size} exercises declined twice in a row. Review fatigue across workouts before
          changing the plan.
        </p>
      )}
      {flags.length > 0 ? (
        <div className="grid gap-3 border-t border-divider pt-3">
          {flags.map((t) => (
            <div key={t.key}>
              <h3 className="font-semibold">
                {t.name} · {t.first.machine?.name ?? "Unspecified equipment"}
              </h3>
              <p className="mt-1 text-label text-muted">{t.pattern?.text}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-label text-muted">
          A single difficult day is inconclusive. Repeated declines need three comparable workouts.
          A possible plateau needs at least three matching results over four weeks.
        </p>
      )}
      <p className="text-label text-muted">
        These checks compare complete exercise rows at the same load and exact RIR by set. Your plan
        stays unchanged.
      </p>
    </Card>
  );
}
