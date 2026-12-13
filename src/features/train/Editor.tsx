import up from "@material-symbols/svg-400/rounded/arrow_upward.svg";
import down from "@material-symbols/svg-400/rounded/arrow_downward.svg";
import edit from "@material-symbols/svg-400/rounded/edit.svg";
import { useState } from "react";
import type { Version } from "../../data/database";
import { repository } from "../../data/repository";
import { reorder, selectExercise } from "../../domain/plan";
import { baseline, type Prescription, type Template } from "../../domain/programme";
import { Button, IconButton } from "../../shared/Actions";
import { Field } from "../../shared/Fields";
import { Overlay } from "../../shared/Overlay";
import { localDay } from "../home/model";
import { Counts, PlanRow, Rows } from "./Rows";
import { writeError } from "./session";

function EditRow({
  row,
  close,
  apply,
}: {
  row: Prescription;
  close: () => void;
  apply: (row: Prescription) => void;
}) {
  const [draft, setDraft] = useState(row);
  const choice = draft.choices[0];
  if (!choice) return null;
  return (
    <Overlay sheet title="Edit exercise" onDismiss={close}>
      <label className="grid gap-2 font-medium">
        Exercise
        <select
          className="w-full min-w-0 rounded-control border border-outline bg-canvas p-2"
          value={choice.exerciseId}
          onChange={(event) => setDraft(selectExercise(draft, event.target.value))}
        >
          {draft.choices.map((option) => (
            <option key={option.exerciseId} value={option.exerciseId}>
              {option.name}
            </option>
          ))}
        </select>
      </label>
      <Targets draft={draft} apply={apply} />
    </Overlay>
  );
}

function Targets({ draft, apply }: { draft: Prescription; apply: (row: Prescription) => void }) {
  const [error, setError] = useState("");
  const choice = draft.choices[0];
  if (!choice) return null;
  const unit = choice.unit.replaceAll("-", " ");
  return (
    <form
      className="mt-4 grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const value = (name: string) => Number(values.get(name));
        const min = value("low"),
          max = value("high"),
          low = value("rirLow"),
          high = value("rirHigh");
        if (![min, max, low, high, value("sets")].every(Number.isSafeInteger)) {
          setError("Enter whole numbers within the allowed ranges.");
          return;
        }
        if (max < min || high < low) {
          setError("Each maximum must be at least its minimum.");
          return;
        }
        apply({
          ...draft,
          sets: value("sets"),
          rir: [low, high],
          choices: [{ ...choice, target: [min, max] }, ...draft.choices.slice(1)],
        });
      }}
    >
      <Field
        name="sets"
        label="Working sets"
        type="number"
        inputMode="numeric"
        min={1}
        required
        defaultValue={draft.sets}
      />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-3">
        <Field
          key={`low-${choice.exerciseId}`}
          name="low"
          label={`Min ${unit}`}
          type="number"
          inputMode="numeric"
          min={1}
          required
          defaultValue={choice.target[0]}
        />
        <Field
          key={`high-${choice.exerciseId}`}
          name="high"
          label={`Max ${unit}`}
          type="number"
          inputMode="numeric"
          min={1}
          required
          defaultValue={choice.target[1]}
        />
        <Field
          name="rirLow"
          label="Min RIR"
          type="number"
          inputMode="numeric"
          min={0}
          max={5}
          required
          defaultValue={draft.rir[0]}
        />
        <Field
          name="rirHigh"
          label="Max RIR"
          type="number"
          inputMode="numeric"
          min={0}
          max={5}
          required
          defaultValue={draft.rir[1]}
        />
      </div>
      {error && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
      <Button type="submit">Apply changes</Button>
    </form>
  );
}

export function Editor({ template, version }: { template: Template; version: Version }) {
  const [base, setBase] = useState(template);
  const [rows, setRows] = useState(base.rows);
  const [editing, setEditing] = useState<Prescription>();
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const stale = base.revision < template.revision;
  const dirty = JSON.stringify(rows) !== JSON.stringify(base.rows);
  function change(next: typeof rows, message: string) {
    setRows(next);
    setNotice(message);
    setError("");
  }
  async function save() {
    if (stale || busy) return;
    setBusy(true);
    try {
      const result = await repository.revise(template.slot, rows, localDay(new Date()), version);
      setBase(result);
      change(result.rows, `${result.slot} saved as revision ${result.revision}.`);
      setReview(false);
    } catch (reason) {
      setError(writeError(reason));
    } finally {
      setBusy(false);
    }
  }
  const reset = baseline.find((t) => t.slot === template.slot);
  return (
    <>
      <p className="mb-3 text-muted">
        For future workouts only. Your current draft stays unchanged. Leaving without saving cancels
        edits.
      </p>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-2">
        <Counts rows={rows} />
        {reset && (
          <button
            type="button"
            className="rounded-lg font-semibold text-aqua"
            onClick={() => change(reset.rows, "Baseline restored for review.")}
          >
            Reset to baseline
          </button>
        )}
      </div>
      <Rows>
        {rows.map((row, i) => {
          const name = row.choices[0]?.name;
          return (
            <PlanRow key={row.id} row={row}>
              <div className="edit-controls flex flex-wrap items-center">
                <IconButton
                  icon={up}
                  label={`Move ${name} up`}
                  disabled={!i}
                  onClick={() => change(reorder(rows, i, -1), `${name} moved to position ${i}.`)}
                />
                <IconButton
                  icon={down}
                  label={`Move ${name} down`}
                  disabled={i === rows.length - 1}
                  onClick={() => change(reorder(rows, i, 1), `${name} moved to position ${i + 2}.`)}
                />
                <IconButton icon={edit} label={`Edit ${name}`} onClick={() => setEditing(row)} />
              </div>
            </PlanRow>
          );
        })}
      </Rows>
      <div className="plan-actions">
        <p role="status" className="mb-2 text-center text-label text-aqua empty:hidden">
          {notice}
        </p>
        {stale ? (
          <>
            <p role="alert">A newer revision exists. Reload it before editing.</p>
            <Button
              onClick={() => {
                setBase(template);
                change(template.rows, "Latest template loaded.");
              }}
            >
              Reload template
            </Button>
          </>
        ) : (
          <Button className="w-full" disabled={!dirty} onClick={() => setReview(true)}>
            Review changes
          </Button>
        )}
      </div>
      {editing && (
        <EditRow
          row={editing}
          close={() => setEditing(undefined)}
          apply={(updated) => {
            change(
              rows.map((r) => (r.id === updated.id ? updated : r)),
              "Exercise updated. Review before saving.",
            );
            setEditing(undefined);
          }}
        />
      )}
      {review && (
        <Overlay
          sheet
          title={`Save ${template.slot}?`}
          onDismiss={() => {
            if (!busy) setReview(false);
          }}
        >
          <p className="mb-2">
            This creates a new revision for future workouts. Saved workouts and open drafts keep
            their original plans.
          </p>
          <Counts rows={rows} />
          <div className="my-4">
            <Rows>
              {rows.map((row) => (
                <PlanRow key={row.id} row={row} />
              ))}
            </Rows>
          </div>
          {(stale || error) && (
            <p role="alert" className="mb-2 text-error">
              {stale ? "This template changed. Reopen the editor." : error}
            </p>
          )}
          <Button className="w-full" disabled={busy || stale} onClick={save}>
            Save template
          </Button>
        </Overlay>
      )}
    </>
  );
}
