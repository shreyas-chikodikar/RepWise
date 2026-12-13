import calendar from "@material-symbols/svg-400/rounded/calendar_month.svg";
import rotation from "@material-symbols/svg-400/rounded/autorenew.svg";
import { useLiveQuery } from "dexie-react-hooks";
import { useToday } from "../../shared/useToday";
import { useState } from "react";
import { Link } from "react-router";
import { repository } from "../../data/repository";
import { localDay } from "../../domain/dates";
import { emptyName } from "../../domain/plan";
import { progression } from "../../domain/progression";
import { type Period, trainingReport, type TrainingReport } from "../../domain/training";
import { Button, Card, Icon } from "../../shared/Actions";
import { ErrorState, LoadingState } from "../../shared/Feedback";
import { ExerciseProgress } from "./ExerciseProgress";
import { Effort, MuscleSets, Recovery } from "./TrainingMetrics";

type Data = Awaited<ReturnType<typeof repository.readHistory>>;
const format = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
function date(day: string) {
  return format.format(new Date(`${day}T12:00`));
}
function dateSpan(from?: string, to?: string) {
  if (!from || !to) return "";
  return from === to ? date(from) : `${date(from)} – ${date(to)}`;
}

function PeriodPicker({
  period,
  choose,
  report,
}: {
  period: Period;
  choose: (value: Period) => void;
  report: TrainingReport;
}) {
  const weekly = "weeks" in period;
  const { groups, weeks, sessions } = report;
  const range = weekly
    ? dateSpan(weeks.at(-1)?.start, weeks[0]?.through)
    : dateSpan(sessions.at(-1)?.day, sessions[0]?.day);
  return (
    <>
      <fieldset className="mb-3 flex min-w-0 border-b border-divider">
        <legend className="sr-only">Training view</legend>
        {["Calendar", "Rotation"].map((view, i) => (
          <label
            key={view}
            className="flex min-h-touch min-w-0 flex-1 flex-wrap items-center justify-center gap-2 border-b-[3px] border-transparent py-2 font-semibold text-muted hover:bg-surface has-checked:border-aqua has-checked:text-aqua has-focus-visible:outline-3 has-focus-visible:outline-focus"
          >
            <input
              type="radio"
              className="sr-only"
              name="view"
              checked={i === 0 ? weekly : !weekly}
              onChange={() => choose(i === 0 ? { weeks: 4 } : { rotation: 0 })}
            />
            <Icon src={i === 0 ? calendar : rotation} size={20} />
            {view}
          </label>
        ))}
      </fieldset>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        {weekly ? (
          <select
            aria-label="Calendar period"
            value={period.weeks}
            onChange={(e) => choose({ weeks: Number(e.target.value) })}
            className="max-w-full rounded-control bg-raised px-3 font-semibold"
          >
            {[1, 4, 8, 12].map((n) => (
              <option key={n} value={n}>
                {n === 1 ? "This week" : `Last ${n} weeks`}
              </option>
            ))}
          </select>
        ) : (
          groups.length > 0 && (
            <select
              aria-label="Training rotation"
              value={period.rotation}
              onChange={(e) => choose({ rotation: Number(e.target.value) })}
              className="max-w-full rounded-control bg-raised px-3 font-semibold"
            >
              {groups.map((g, i) => (
                <option key={g[0]?.id} value={i}>
                  Rotation {groups.length - i} · {g.length} of 4
                </option>
              ))}
            </select>
          )
        )}
        <p role="status" className="text-label text-muted">
          {range}
        </p>
      </div>
    </>
  );
}

function Attendance({ report, goal }: { report: TrainingReport; goal: number }) {
  const { sessions, weeks, sets, partial } = report;
  const weekly = weeks.length > 0;
  return (
    <Card>
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-2">
        <div>
          <p className="text-label font-medium text-muted">
            {weekly ? "Workouts" : "Slots completed"}
          </p>
          <p className="font-display text-screen font-extrabold tabular-nums">
            {sessions.length}
            {!weekly && " / 4"}
          </p>
        </div>
        <div>
          <p className="text-label font-medium text-muted">Working sets</p>
          <p className="font-display text-screen font-extrabold tabular-nums">{sets}</p>
        </div>
        <div>
          <p className="text-label font-medium text-muted">Training days</p>
          <p className="font-display text-screen font-extrabold tabular-nums">
            {new Set(sessions.map((s) => s.day)).size}
          </p>
        </div>
      </div>
      <p className="mt-2 text-label text-muted">
        {weekly
          ? `${sessions.length - partial} complete · ${partial} partial · Includes this week so far`
          : sessions.length === 4
            ? "Full rotation"
            : "Rotation in progress"}
      </p>
      <details className="mt-3 border-t border-divider">
        <summary className="min-h-touch cursor-pointer pt-3 font-semibold text-aqua">
          {weekly ? "Weekly attendance" : "Rotation details"}
        </summary>
        {weekly ? (
          <div className="grid gap-2 text-label">
            <p className="text-muted">Monday to Sunday · Weekly goal {goal} workouts</p>
            {weeks.map((w) => (
              <div key={w.start} className="flex flex-wrap items-baseline justify-between gap-x-2">
                <span>{dateSpan(w.start, w.through)}</span>
                <strong>
                  {w.sessions.length} {w.sessions.length === 1 ? "workout" : "workouts"} ·{" "}
                  {w.sessions.reduce((n, s) => n + s.completedWorkingSets, 0)} sets
                </strong>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-label text-muted">
            Starts at the first completed template and follows Upper A → Lower A → Upper B → Lower B
            in a loop. Partial, custom and out-of-sequence workouts appear in Calendar only.
          </p>
        )}
        <ul className="mt-2 divide-y divide-divider">
          {[...sessions].reverse().map((s) => (
            <li key={s.id}>
              <Link
                className="flex min-h-touch flex-wrap items-center justify-between gap-x-3 py-2 text-label hover:underline"
                to={`/history/${s.id}`}
              >
                <span>
                  {date(s.day)} ·{" "}
                  {s.snapshot.slot === emptyName ? "Custom workout" : s.snapshot.slot}
                </span>
                <span className="font-semibold text-aqua">
                  {s.completedWorkingSets} {s.completedWorkingSets === 1 ? "set" : "sets"} ·{" "}
                  {s.status}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </details>
    </Card>
  );
}

function Dashboard({ data, day }: { data: Data; day: string }) {
  const [period, choose] = useState<Period>({ weeks: 4 });
  const { state, history } = data;
  const report = trainingReport(history, state.library, new Date(`${day}T12:00`), period);
  const trends = progression(report, state.library);
  return (
    <>
      <PeriodPicker period={period} choose={choose} report={report} />
      {!report.sessions.length ? (
        <Card className="grid justify-items-start gap-2">
          <h2 className="text-title">
            {"rotation" in period ? "No completed template yet" : "No workouts in this period"}
          </h2>
          <p className="text-muted">
            {"rotation" in period
              ? "A rotation starts with a complete template workout. Calendar includes partial and custom workouts."
              : report.saved.length
                ? "Choose a longer period to see earlier workouts."
                : "Save a complete or partial workout to see attendance, sets and effort here."}
          </p>
          <Link className="inline-flex min-h-touch items-center font-bold text-aqua" to="/train">
            Go to Train
          </Link>
        </Card>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 @min-[49rem]:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] @min-[49rem]:gap-6">
          <div className="grid grid-cols-1 gap-4">
            <Attendance report={report} goal={state.weeklyGoal} />
            <MuscleSets report={report} />
            <Effort report={report} />
          </div>
          <div className="grid grid-cols-1 gap-4">
            <ExerciseProgress trends={trends} />
            <Recovery report={report} trends={trends} />
          </div>
        </div>
      )}
    </>
  );
}

export default function TrainingInsights() {
  const [refresh, retry] = useState(0);
  const day = localDay(useToday());
  const data = useLiveQuery(() => repository.readHistory().catch(() => null), [refresh]);
  if (data === undefined) return <LoadingState label="Reading saved workouts…" />;
  if (!data)
    return (
      <ErrorState
        title="Can’t open training insights"
        description="Check local storage and try again."
        action={<Button onClick={() => retry(refresh + 1)}>Retry</Button>}
      />
    );
  return <Dashboard key={data.state.generation} data={data} day={day} />;
}
