import pencil from "@material-symbols/svg-400/rounded/edit.svg";
import { workoutProgress } from "../../domain/progression";
import type { Library } from "../../domain/library";
import type { Session } from "../../data/database";
import { emptyName } from "../../domain/plan";
import type { LoggedSet } from "../../domain/log";
import { compareWorkout, difference, type finishPlan } from "../../domain/review";
import { exerciseName } from "../../domain/workout";
import { Card, IconButton } from "../../shared/Actions";
import { resultText, setLabel } from "./SetEntry";

type Summary = { session: Session; plan: ReturnType<typeof finishPlan> };
export function WorkoutSummary({ session, plan: { model, working, warmups, remaining } }: Summary) {
  const valid = !!session.completedWorkingSets || !!working.length;
  const partial =
    session.status === "draft"
      ? session.completedWorkingSets !== model.total
      : session.status === "partial";
  const title = session.snapshot.slot === emptyName ? "Custom workout" : session.snapshot.slot;
  return (
    <Card elevated className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-screen">{title}</h2>
        <span className="rounded-full bg-selected px-3 py-1 font-semibold text-aqua">
          {!valid ? "Draft" : partial ? "Partial" : "Complete"}
        </span>
      </div>
      <p className="font-semibold">
        {session.completedWorkingSets} of {model.total} working sets
      </p>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-label text-muted">
        <span>{warmups} warm-ups</span>
        <span>{model.skipped} skipped</span>
        <span>{remaining} unlogged</span>
      </div>
      <p className="text-label text-muted">
        Workout date · <time dateTime={session.day}>{session.day}</time>
      </p>
    </Card>
  );
}

export function WorkoutResults({
  session,
  plan: { model, working },
  history,
  library,
  edit,
}: Summary & { history: Session[]; library?: Library; edit?: (set: LoggedSet) => void }) {
  const { records, comparisons } = compareWorkout(session, history);
  const trends = workoutProgress(session, history, library);
  const rows = (
    <div className="divide-y divide-divider">
      {Object.values(session.changes).includes(null) && (
        <p className="py-3">Optional glute machine omitted before starting.</p>
      )}
      {model.rows.map(({ row, exercise, records: sets, settings, remaining, done, target }) => (
        <div key={row.id} className="grid gap-2 py-3">
          <h3 className="text-body">
            {exercise.name} · {done} of {target}
          </h3>
          {sets.map((set) => {
            const previous = comparisons.get(set);
            return (
              <div
                key={`${!!set.warmup}-${set.number}`}
                className="flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-label font-medium text-aqua">
                    {setLabel(set)} · {exerciseName(row, set.exerciseId)}
                  </p>
                  <p>{resultText(set)}</p>
                  {previous && (
                    <>
                      <p className="text-label text-muted">
                        Previous · {resultText(previous.set)} · {previous.day}
                      </p>
                      <p className="text-label font-semibold">{difference(set, previous.set)}</p>
                    </>
                  )}
                </div>
                {edit && (
                  <IconButton
                    icon={pencil}
                    label={`Edit ${setLabel(set)} · ${exerciseName(row, set.exerciseId)}`}
                    onClick={() => edit(set)}
                  />
                )}
              </div>
            );
          })}
          {!!remaining && (
            <p className="text-label text-muted">
              {remaining} {settings.skipped ? "skipped" : "unlogged"}
            </p>
          )}
        </div>
      ))}
    </div>
  );
  return (
    <>
      <Card className="grid gap-3">
        <h2 className="text-title">Record changes</h2>
        {records.length ? (
          <>
            {records.map((record) => (
              <div key={JSON.stringify(record)} className="border-t border-divider pt-2">
                <p className="font-semibold">{record.exercise}</p>
                <p className="text-label text-muted">{record.label}</p>
                <p className="font-semibold text-aqua">
                  {record.before} → {record.after} {record.unit}
                </p>
              </div>
            ))}
            {working.some((set) => set.right !== undefined) && (
              <p className="text-label text-muted">
                Side comparisons use the lower of the two values.
              </p>
            )}
          </>
        ) : (
          <p className="text-muted">
            {comparisons.size
              ? "No new records for comparable sets."
              : session.status === "draft"
                ? "No comparable sets yet. This workout will provide a baseline."
                : "No earlier matching sets."}
          </p>
        )}
      </Card>

      {trends.length > 0 && (
        <details className="min-w-0 rounded-card bg-surface px-4">
          <summary className="cursor-pointer rounded-control py-4 font-bold">
            Progress by exercise
          </summary>
          {trends.map(({ key, name, first, guidance, comparison }) => (
            <div key={key} className="grid gap-1 border-t border-divider py-3">
              <h3>
                {name}
                {first.machine && ` · ${first.machine.name}`}
              </h3>
              {comparison && <p className="font-semibold text-aqua">{comparison}</p>}
              <p className="text-muted">{guidance}</p>
            </div>
          ))}
        </details>
      )}
      {edit ? (
        <Card>
          <h2 className="text-title">Exercises and skipped work</h2>
          {rows}
        </Card>
      ) : (
        <details className="min-w-0 rounded-card bg-surface px-4">
          <summary className="cursor-pointer rounded-control py-4 font-bold">
            Exercises and skipped work
          </summary>
          {rows}
        </details>
      )}
    </>
  );
}
