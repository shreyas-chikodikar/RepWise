import chevron from "@material-symbols/svg-400/rounded/chevron_right.svg";
import tune from "@material-symbols/svg-400/rounded/tune.svg";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import type { Session } from "../../data/database";
import { repository } from "../../data/repository";
import { emptyName } from "../../domain/plan";
import { slots } from "../../domain/programme";
import { newestFirst } from "../../domain/review";
import { exerciseName } from "../../domain/workout";
import { Button, Card, Icon } from "../../shared/Actions";
import { ErrorState, LoadingState } from "../../shared/Feedback";
import { localDay } from "../home/model";
import { Calendar } from "./Calendar";
import { Detail } from "./Detail";

const dateLabel = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const field = "w-full min-w-0 rounded-control border border-outline bg-canvas px-2";
const name = (slot: string) => (slot === emptyName ? "Custom workout" : slot);

function Workouts({ history }: { history: Session[] }) {
  const [params, update] = useSearchParams();
  const get = (key: string) => params.get(key) ?? "";
  const from = get("from"),
    to = get("to"),
    exercise = get("exercise"),
    slot = get("workout"),
    day = get("day");
  const month = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(get("month"))
    ? get("month")
    : localDay(new Date()).slice(0, 7);
  function change(values: Record<string, string>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    update(next, { replace: true });
  }
  const exercises = new Map<string, string>();
  const days = new Map<string, number>();
  const filtered = history
    .filter((s) => {
      const sets = s.log?.sets ?? [];
      for (const set of sets) {
        const row = s.snapshot.rows.find((r) => r.id === set.rowId);
        if (row) exercises.set(set.exerciseId, exerciseName(row, set.exerciseId));
      }
      if (
        (from && s.day < from) ||
        (to && s.day > to) ||
        (slot && s.snapshot.slot !== slot) ||
        (exercise && !sets.some((set) => set.exerciseId === exercise))
      )
        return false;
      days.set(s.day, (days.get(s.day) ?? 0) + 1);
      return !day || day === s.day;
    })
    .sort(newestFirst);
  const active = from || to || exercise || slot || day;
  const invalid = !!from && !!to && from > to;
  const query = params.size ? `?${params.toString()}` : "";
  return (
    <div className="grid grid-cols-1 items-start gap-4 @min-[49rem]:grid-cols-[minmax(23rem,2fr)_3fr] @min-[49rem]:gap-6">
      <div className="grid min-w-0 grid-cols-1 gap-3">
        <Calendar
          month={month}
          days={days}
          selected={day}
          select={(day) => change({ day })}
          move={(month) => change({ month, day: "" })}
        />
        <details className="min-w-0 rounded-card bg-surface px-4">
          <summary className="min-h-touch cursor-pointer py-3 font-bold">
            <Icon src={tune} size={20} /> Filters{active ? " · On" : ""}
          </summary>
          <div className="grid grid-cols-1 gap-3 pb-4">
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.5rem),1fr))] gap-2">
              {["from", "to"].map((key) => (
                <label key={key} className="grid min-w-0 gap-1 font-medium">
                  {key === "from" ? "From" : "To"}
                  <input
                    type="date"
                    className={field}
                    value={get(key)}
                    onChange={(e) => change({ [key]: e.target.value, day: "" })}
                  />
                </label>
              ))}
            </div>
            {invalid && (
              <p className="text-error" role="alert">
                Choose an end date on or after the start date.
              </p>
            )}
            <label className="grid min-w-0 gap-1 font-medium">
              Workout
              <select
                className={field}
                value={slot}
                onChange={(e) => change({ workout: e.target.value })}
              >
                <option value="">All workouts</option>
                {[...slots, emptyName].map((s) => (
                  <option key={s} value={s}>
                    {name(s)}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 font-medium">
              Exercise
              <select
                className={field}
                value={exercise}
                onChange={(e) => change({ exercise: e.target.value })}
              >
                <option value="">All logged exercises</option>
                {[...exercises]
                  .sort((a, b) => a[1].localeCompare(b[1]))
                  .map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
              </select>
            </label>
          </div>
        </details>
      </div>
      <section className="grid min-w-0 grid-cols-1 gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <h2 className="text-title">Workouts</h2>
          {active && (
            <button
              type="button"
              className="font-semibold text-aqua"
              onClick={() => update({}, { replace: true })}
            >
              Clear filters
            </button>
          )}
        </div>
        <p role="status" className="text-label text-muted">
          {filtered.length} {filtered.length === 1 ? "workout" : "workouts"} ·{" "}
          {day ||
            [from && `From ${from}`, to && `To ${to}`].filter(Boolean).join(" ") ||
            "All dates"}
          {slot && ` · ${name(slot)}`}
          {exercise && ` · ${exercises.get(exercise)}`}
        </p>
        {!filtered.length && (
          <Card>
            <h3 className="text-title">
              {history.length ? "No matching workouts" : "No saved workouts yet"}
            </h3>
            <p className="mt-2 text-muted">
              {history.length
                ? "Try another date or clear your filters."
                : "Complete and partial workouts appear here after you save them."}
            </p>
            {!history.length && (
              <Link
                to="/train"
                className="inline-flex min-h-touch items-center font-bold text-aqua"
              >
                Go to Train
              </Link>
            )}
          </Card>
        )}
        <ol className="grid grid-cols-1 gap-3">
          {filtered.map((s) => (
            <li key={s.id}>
              <Link
                to={`/history/${s.id}${query}`}
                className="flex items-center gap-2 rounded-card bg-surface px-4 py-4 hover:bg-raised"
              >
                <div className="min-w-0 flex-1">
                  <time className="text-label font-medium text-muted" dateTime={s.day}>
                    {dateLabel.format(new Date(`${s.day}T12:00`))}
                  </time>
                  <div className="my-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h3 className="text-title">{name(s.snapshot.slot)}</h3>
                    <span
                      className={
                        s.status === "partial"
                          ? "text-label font-semibold text-warning"
                          : "text-label font-semibold text-success"
                      }
                    >
                      {s.status === "partial" ? "Partial" : "Complete"}
                    </span>
                  </div>
                  <p className="text-muted">
                    {s.completedWorkingSets} working {s.completedWorkingSets === 1 ? "set" : "sets"}
                  </p>
                  {s.note && <p className="mt-1 line-clamp-2">{s.note}</p>}
                </div>
                <span className="text-aqua">
                  <Icon src={chevron} />
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

export default function HistoryContent({ id }: { id?: string }) {
  const [refresh, retry] = useState(0);
  const data = useLiveQuery(() => repository.readHistory().catch(() => null), [refresh]);
  const session = data?.history.find((s) => s.id === id);
  return data === undefined ? (
    <LoadingState label="Opening history…" />
  ) : data === null ? (
    <ErrorState
      title="Can’t open history"
      action={<Button onClick={() => retry(refresh + 1)}>Retry</Button>}
    />
  ) : !id ? (
    <Workouts history={data.history} />
  ) : session ? (
    <Detail key={id} session={session} {...data} />
  ) : (
    <ErrorState
      title="Saved workout not found"
      action={
        <Link to="/history" className="text-aqua underline">
          View history
        </Link>
      }
    />
  );
}
