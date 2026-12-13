import swap from "@material-symbols/svg-400/rounded/swap_horiz.svg";
import { useState } from "react";
import { type Changes, prepare, prescription, selectExercise } from "../../domain/plan";
import type { Prescription, Template } from "../../domain/programme";
import { Button, IconButton } from "../../shared/Actions";
import { Overlay } from "../../shared/Overlay";
import { Counts, PlanRow, Rows } from "./Rows";
import { useStart } from "./session";
import type { TrainingData } from "./Training";

function Swap({
  row,
  initial,
  close,
  apply,
}: {
  row: Prescription;
  initial: string | null;
  close: () => void;
  apply: (choice: string | null) => void;
}) {
  const [selected, setSelected] = useState(initial);
  return (
    <Overlay sheet title="Swap exercise" onDismiss={close}>
      <p className="mb-4 text-muted">Today only · {row.choices[0]?.name}</p>
      <fieldset className="grid min-w-0 gap-2">
        <legend className="sr-only">Choose an exercise for today</legend>
        {row.choices.map((choice) => (
          <label
            key={choice.exerciseId}
            className="flex min-h-touch items-center gap-3 rounded-control border border-divider p-3 has-checked:border-aqua has-checked:bg-selected"
          >
            <input
              type="radio"
              name="alternative"
              className="size-5 shrink-0"
              checked={selected === choice.exerciseId}
              onChange={() => setSelected(choice.exerciseId)}
            />
            <span>
              <span className="block font-semibold">{choice.name}</span>
              <span className="text-label text-muted">
                {prescription(selectExercise(row, choice.exerciseId))}
              </span>
            </span>
          </label>
        ))}
        {row.optional && (
          <label className="flex min-h-touch items-center gap-3 rounded-control border border-divider p-3 has-checked:border-aqua has-checked:bg-selected">
            <input
              type="radio"
              name="alternative"
              className="size-5 shrink-0"
              checked={selected === null}
              onChange={() => setSelected(null)}
            />
            Omit today
          </label>
        )}
      </fieldset>
      <Button
        className="mt-4 w-full"
        disabled={selected === initial}
        onClick={() => apply(selected)}
      >
        {selected === null ? "Omit for today" : "Swap for today"}
      </Button>
    </Overlay>
  );
}

export function Preview({
  template,
  data,
  description,
}: {
  template: Template;
  data: TrainingData;
  description: string;
}) {
  const [original, setOriginal] = useState(template);
  const [changes, setChanges] = useState<Changes>({});
  const [editing, setEditing] = useState<Prescription>();
  const actions = useStart(data.state);
  const active = data.active;
  const plan = prepare(original, changes);
  const stale = original.revision !== template.revision;
  function change(row: Prescription, id?: string | null) {
    const next = { ...changes };
    if (id === undefined || id === row.choices[0]?.exerciseId) delete next[row.id];
    else next[row.id] = id;
    setChanges(next);
    setEditing(undefined);
  }
  return (
    <>
      <h2 className="text-title">{description}</h2>
      <div className="mb-4 mt-1" role="status">
        <Counts rows={plan.rows} />
      </div>
      <Rows>
        {original.rows.map((row) => {
          const selected = changes[row.id];
          const current = selected ? selectExercise(row, selected) : row;
          const name = row.choices[0]?.name;
          return (
            <PlanRow
              key={row.id}
              row={current}
              omitted={selected === null}
              changed={selected !== undefined}
              details={
                selected !== undefined && (
                  <div className="flex flex-wrap items-center gap-x-2 text-label">
                    <span>
                      Today only · {selected === null ? "Optional omission" : `Originally ${name}`}
                    </span>
                    <button
                      type="button"
                      className="rounded-lg px-1 font-bold text-aqua underline"
                      aria-label={`Undo change to ${name}`}
                      onClick={(event) => {
                        event.currentTarget
                          .closest("li")
                          ?.querySelector<HTMLButtonElement>("button[aria-haspopup]")
                          ?.focus();
                        change(row);
                      }}
                    >
                      Undo
                    </button>
                  </div>
                )
              }
            >
              {(row.choices.length > 1 || row.optional) && (
                <IconButton
                  icon={swap}
                  aria-haspopup="dialog"
                  label={row.optional ? `Options for ${name}` : `Swap ${name}`}
                  onClick={() => setEditing(row)}
                />
              )}
            </PlanRow>
          );
        })}
      </Rows>
      <div className="plan-actions">
        {actions.error && (
          <p role="alert" className="mb-2 text-error">
            {actions.error}
          </p>
        )}
        {active ? (
          <>
            <p className="mb-2 text-center text-label text-muted">
              Another workout is open. This preview won’t change it.
            </p>
            <Button className="w-full" onClick={() => actions.resume(active)}>
              Resume workout
            </Button>
          </>
        ) : stale ? (
          <>
            <p role="alert">The template changed. Reload to clear this preview.</p>
            <Button
              onClick={() => {
                setOriginal(template);
                setChanges({});
                setEditing(undefined);
              }}
            >
              Reload template
            </Button>
          </>
        ) : (
          <>
            <p className="mb-2 text-center text-label text-muted">Changes apply to today only.</p>
            <Button
              className="w-full"
              disabled={actions.busy}
              onClick={() =>
                actions.start({ slot: original.slot, revision: original.revision, changes })
              }
            >
              Start workout
            </Button>
          </>
        )}
      </div>
      {editing && (
        <Swap
          row={editing}
          initial={
            changes[editing.id] === undefined
              ? (editing.choices[0]?.exerciseId ?? null)
              : (changes[editing.id] ?? null)
          }
          close={() => setEditing(undefined)}
          apply={(id) => change(editing, id)}
        />
      )}
    </>
  );
}
