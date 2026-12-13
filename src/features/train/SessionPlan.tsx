import edit from "@material-symbols/svg-400/rounded/edit.svg";
import up from "@material-symbols/svg-400/rounded/arrow_upward.svg";
import down from "@material-symbols/svg-400/rounded/arrow_downward.svg";
import more from "@material-symbols/svg-400/rounded/more_horiz.svg";
import { useState } from "react";
import type { WorkoutLog } from "../../domain/log";
import { prescription, selectExercise } from "../../domain/plan";
import { type Command, exerciseName, type Position, type Workout } from "../../domain/workout";
import { Button, IconButton, Icon } from "../../shared/Actions";
import { Overlay, ConfirmDialog } from "../../shared/Overlay";
import { PlanRow, Rows } from "./Rows";
import { resultText, setLabel } from "./SetEntry";

interface Controls {
  run: (command: Command) => void;
  disabled?: boolean;
}

export function ExerciseOptions({
  item,
  run,
  disabled,
  compact = false,
}: Controls & { item: Position; compact?: boolean }) {
  const [open, show] = useState(false);
  const [removing, confirmRemoval] = useState(false);
  const { row, exercise, settings, remaining, pending, records, target } = item;
  const rowId = row.id;
  const alternatives = row.choices.filter((choice) => choice.exerciseId !== exercise.exerciseId);
  function choose(command: Command) {
    show(false);
    run(command);
  }
  return (
    <>
      {compact ? (
        <IconButton
          icon={more}
          disabled={disabled}
          label={`Options for ${exercise.name}`}
          onClick={() => show(true)}
        />
      ) : (
        <Button variant="outline" disabled={disabled} onClick={() => show(true)}>
          Exercise options
        </Button>
      )}
      {removing && (
        <ConfirmDialog
          title="Remove this entry?"
          description="This clears the reopened values. Planned working sets stay available to log again."
          confirmLabel="Remove entry"
          onDismiss={() => confirmRemoval(false)}
          onConfirm={() => {
            confirmRemoval(false);
            choose({ type: "clearCorrection", rowId });
          }}
        />
      )}
      {open && (
        <Overlay sheet title={exercise.name} onDismiss={() => show(false)}>
          <p className="mb-4 text-muted">
            {item.done} saved · {remaining} remaining. Changes apply only to this draft.
          </p>
          <div className="grid gap-2">
            {settings.skipped ? (
              <Button onClick={() => choose({ type: "restore", rowId })}>
                Restore remaining sets
              </Button>
            ) : (
              <>
                {settings.correction && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      show(false);
                      confirmRemoval(true);
                    }}
                  >
                    Remove reopened entry
                  </Button>
                )}
                {pending &&
                  !settings.correction &&
                  (item.warmup ? (
                    <Button
                      variant="secondary"
                      onClick={() => choose({ type: "cancelWarmup", rowId })}
                    >
                      Return to working set
                    </Button>
                  ) : (
                    <Button variant="secondary" onClick={() => choose({ type: "warmup", rowId })}>
                      Add warm-up
                    </Button>
                  ))}
                <Button variant="secondary" onClick={() => choose({ type: "extra", rowId })}>
                  Add extra set
                </Button>
                {!!settings.extra &&
                  settings.correction?.number !== target &&
                  !records.some((s) => !s.warmup && s.number === target) && (
                    <Button
                      variant="outline"
                      onClick={() => choose({ type: "removeExtra", rowId })}
                    >
                      Remove unlogged extra set
                    </Button>
                  )}
                {pending && !settings.correction && remaining > 0 && alternatives.length > 0 && (
                  <div className="mt-3 grid gap-2">
                    <h3 className="text-title">Swap remaining work</h3>
                    <p className="text-label text-muted">
                      Saved sets keep their original exercise. Switch back to recover unfinished
                      inputs.
                    </p>
                    {alternatives.map((choice) => (
                      <button
                        type="button"
                        key={choice.exerciseId}
                        className="min-h-touch rounded-control bg-canvas p-3 text-left hover:bg-selected"
                        onClick={() =>
                          choose({ type: "swap", rowId, exerciseId: choice.exerciseId })
                        }
                      >
                        <span className="block font-semibold text-aqua">Swap to {choice.name}</span>
                        <span className="text-label text-muted">
                          {prescription({
                            ...selectExercise(row, choice.exerciseId),
                            sets: remaining,
                          })}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                {pending && (
                  <Button
                    className="mt-2"
                    variant="outline"
                    onClick={() => choose({ type: "omit", rowId })}
                  >
                    Skip remaining work
                  </Button>
                )}
              </>
            )}
          </div>
        </Overlay>
      )}
    </>
  );
}

export function SessionPlan({
  model,
  changes,
  log,
  run,
  disabled,
}: Controls & {
  model: Workout;
  changes: Readonly<Record<string, string | null>>;
  log: WorkoutLog;
}) {
  const [moving, reorder] = useState(false);
  const { rows, current, total } = model;
  const checking = log.phase === "asking";
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <div>
          <h2 className="text-title">Today’s plan</h2>
          <p className="text-muted">
            {rows.length} {rows.length === 1 ? "exercise" : "exercises"} · {total} sets
          </p>
        </div>
        {!checking && rows.length > 1 && (
          <Button variant="secondary" aria-pressed={moving} onClick={() => reorder(!moving)}>
            {moving ? "Done reordering" : "Reorder"}
          </Button>
        )}
      </div>
      {rows.length > 0 && (
        <Rows>
          {rows.map((item) => {
            const { row, exercise, settings, index, records } = item;
            const active = current?.row.id === row.id;
            return (
              <PlanRow
                key={row.id}
                row={row}
                changed={active}
                details={
                  <>
                    {(changes[row.id] ||
                      (settings.exerciseId &&
                        settings.exerciseId !== item.original.choices[0]?.exerciseId)) && (
                      <p className="mt-1 text-label text-aqua">Swapped for today</p>
                    )}
                    {!checking && (
                      <p className="mt-1 text-label text-aqua">
                        {settings.skipped
                          ? `${item.remaining} skipped`
                          : active
                            ? "Current"
                            : item.pending
                              ? "Up next"
                              : "Logged"}
                        {" · "}
                        {item.done} of {item.target} working sets
                      </p>
                    )}
                    {records.map((set) => (
                      <div key={`${!!set.warmup}-${set.number}`} className="mt-2 text-label">
                        <p className="font-semibold">
                          {setLabel(set)} · {exerciseName(row, set.exerciseId)}
                        </p>
                        <p>{resultText(set)}</p>
                        {!moving && !settings.correction && !(set.warmup && item.warmup) && (
                          <button
                            type="button"
                            className="inline-flex min-h-touch items-center gap-1 rounded-control font-semibold text-aqua"
                            disabled={disabled}
                            aria-label={`Edit ${setLabel(set)} of ${exerciseName(row, set.exerciseId)}`}
                            onClick={() => run({ type: "correct", index: log.sets.indexOf(set) })}
                          >
                            <Icon src={edit} size={16} /> Edit
                          </button>
                        )}
                      </div>
                    ))}
                    {!checking && !moving && !active && item.pending && (
                      <button
                        className="min-h-touch rounded-control font-semibold text-aqua underline"
                        type="button"
                        disabled={disabled}
                        onClick={() => run({ type: "jump", rowId: row.id })}
                      >
                        Go to {exercise.name}
                      </button>
                    )}
                    {settings.skipped && (
                      <button
                        type="button"
                        className="min-h-touch rounded-control font-semibold text-aqua underline"
                        disabled={disabled}
                        onClick={() => run({ type: "restore", rowId: row.id })}
                      >
                        Restore {exercise.name}
                      </button>
                    )}
                  </>
                }
              >
                {!checking &&
                  (moving ? (
                    <div className="edit-controls flex">
                      <IconButton
                        icon={up}
                        label={`Move ${exercise.name} up`}
                        disabled={disabled || index === 0}
                        onClick={() => run({ type: "move", rowId: row.id, delta: -1 })}
                      />
                      <IconButton
                        icon={down}
                        label={`Move ${exercise.name} down`}
                        disabled={disabled || index === rows.length - 1}
                        onClick={() => run({ type: "move", rowId: row.id, delta: 1 })}
                      />
                    </div>
                  ) : (
                    <ExerciseOptions item={item} run={run} compact disabled={disabled} />
                  ))}
              </PlanRow>
            );
          })}
        </Rows>
      )}
    </div>
  );
}
