import check from "@material-symbols/svg-400/rounded/check.svg";
import { useLiveQuery } from "dexie-react-hooks";
import { useId, useState } from "react";
import { Link } from "react-router";
import { exercises } from "../../domain/catalogue";
import type { Library } from "../../domain/library";
import { repository } from "../../data/repository";
import {
  blank,
  type Entry,
  type LoggedSet,
  loadType,
  rirOptions,
  sided,
  unitNames,
  validateEntry,
} from "../../domain/log";
import type { Position } from "../../domain/workout";
import { effort, prescription } from "../../domain/plan";
import { Button, Card, Icon } from "../../shared/Actions";
import { Field } from "../../shared/Fields";

function performance(set: LoggedSet) {
  const load =
    set.assistanceKg !== undefined ? `${set.assistanceKg} kg assistance` : `${set.kg} kg`;
  const amount =
    set.right === undefined
      ? `${set.amount} ${unitNames[set.unit].toLowerCase()}`
      : `L ${set.amount} / R ${set.right} ${set.unit === "seconds-per-side" ? "sec" : "reps"}`;
  return `${load} × ${amount}`;
}
export function resultText(set: LoggedSet) {
  return (
    performance(set) +
    (set.rir ? ` · RIR ${set.rir}` : "") +
    (set.load === "per hand" ? " · per hand" : "") +
    (set.machine ? ` · ${set.machine.name}` : "")
  );
}
export function setLabel(set: LoggedSet) {
  return `${set.warmup ? "Warm-up" : set.extra ? "Extra set" : "Set"} ${set.number}`;
}

function Reference({
  current,
  load,
  machineId,
}: {
  machineId?: string;
  current: Position;
  load: LoggedSet["load"];
}) {
  const {
    exercise: { exerciseId, unit, target },
    number,
  } = current;
  const previous = useLiveQuery(async () => {
    try {
      return {
        set: await repository.previousSet(
          exerciseId,
          unit,
          number,
          load,
          current.slot,
          target,
          machineId,
        ),
      };
    } catch {
      return null;
    }
  }, [exerciseId, unit, number, load, current.slot, machineId, ...target]);
  const recent = [...current.records]
    .reverse()
    .find(
      (set) =>
        !set.warmup &&
        set.machine?.id === machineId &&
        set.exerciseId === exerciseId &&
        set.unit === unit &&
        (set.load ?? loadType({}, exerciseId)) === load,
    );
  const suggestion = recent ?? previous?.set;
  return (
    <div className="grid gap-1 rounded-control bg-canvas px-3 py-2 text-label">
      <p className="text-muted">
        <strong>Previous workout</strong> ·{" "}
        {previous === undefined
          ? "Checking…"
          : previous === null
            ? "Unavailable"
            : previous.set
              ? resultText(previous.set)
              : "No matching set yet"}
      </p>
      <p>
        <strong>Suggested</strong> ·{" "}
        {suggestion ? performance(suggestion) : `${target[0]} ${unitNames[unit].toLowerCase()}`}
        <span className="text-muted">
          {" "}
          ({recent ? "last set" : suggestion ? "previous workout" : "plan minimum"})
        </span>
      </p>
    </div>
  );
}

interface Props {
  library?: Library;
  saving: boolean;
  current: Position;
  total: number;
  entry?: Entry;
  change: (entry: Entry) => void;
  complete: () => void;
  disabled?: boolean;
  focused: boolean;
}
export function SetEntry({
  library,
  saving,
  current,
  total,
  entry: raw,
  change,
  complete,
  disabled,
  focused,
}: Props) {
  const { row, exercise, index, number, warmup, target } = current;
  const [attempted, setAttempted] = useState(false);
  const groupId = useId();
  const prefs = library?.preferences[exercise.exerciseId];
  const profile =
    exercises.find((e) => e.id === exercise.exerciseId) ??
    library?.custom.find((e) => e.id === exercise.exerciseId);
  const dumbbell = profile?.equipment === "Dumbbells";
  const bodyweight =
    !raw?.assisted && (profile?.equipment === "Bodyweight" || exercise.exerciseId === "ab-wheel");
  const last = current.records.filter((s) => s.exerciseId === exercise.exerciseId).at(-1);
  const defaultId = last ? last.machine?.id : prefs?.preferred;
  const setup = prefs?.setups?.find(
    (s) => s.id === (raw === undefined ? defaultId : raw.machine?.id),
  );
  const entry: Entry =
    raw === undefined
      ? {
          ...blank,
          ...(dumbbell && { perHand: true }),
          ...(setup && { machine: { id: setup.id, name: setup.name } }),
        }
      : raw;
  const errors = attempted ? validateEntry(entry, exercise.unit, warmup) : {};
  const increment = setup?.increment;
  const type = loadType(entry, exercise.exerciseId);
  const both = sided(exercise.unit);
  const unit = exercise.unit.startsWith("seconds") ? "Seconds" : "Reps";
  const mixed = current.records.some((s) => !s.warmup && s.exerciseId !== exercise.exerciseId);
  const targetText = mixed
    ? `Remaining · ${prescription({ ...row, sets: current.remaining })}`
    : prescription(row);
  const loadField = entry.assisted ? "assistance" : "weight";
  return (
    <Card className={focused ? "focus-entry" : ""}>
      <div className="mb-3">
        <p className="flex flex-wrap items-baseline justify-between gap-x-2 font-semibold text-aqua">
          <span>
            Exercise {index + 1} of {total}
          </span>
          <span>
            {warmup
              ? `Warm-up ${number}`
              : `${number > row.sets ? "Extra set" : "Set"} ${number} of ${target}`}
          </span>
        </p>
        <h2 className={focused ? "mt-1 text-value" : "mt-1 text-screen"}>{exercise.name}</h2>
        {current.settings.correction && (
          <p className="mt-2 text-label text-aqua">
            Editing saved set · Complete it again to confirm.
          </p>
        )}
        <p className="mt-1 text-muted">
          {warmup ? "Separate from working sets" : `${targetText} · Target RIR ${effort(row)}`}
        </p>
      </div>
      {!warmup && (
        <Reference
          key={type + (entry.machine?.id ?? "")}
          current={current}
          load={type}
          machineId={entry.machine?.id}
        />
      )}
      <form
        className="mt-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (disabled) return;
          const invalid = validateEntry(entry, exercise.unit, warmup);
          const first = Object.keys(invalid)[0];
          if (first) {
            setAttempted(true);
            event.currentTarget.querySelector<HTMLInputElement>(`input[name="${first}"]`)?.focus();
            return;
          }
          complete();
        }}
      >
        <fieldset className="grid min-w-0 grid-cols-1 gap-3" disabled={disabled}>
          <legend className="sr-only">Actual set</legend>
          {!!prefs?.setups?.length && (
            <div className="grid min-w-0 gap-1 text-label text-muted">
              <label className="grid min-w-0 gap-1 font-medium">
                Equipment
                <select
                  className="min-w-0 w-full rounded-control bg-raised px-3 text-ink"
                  value={entry.machine?.id ?? ""}
                  onChange={(event) => {
                    const next = prefs.setups?.find((s) => s.id === event.target.value);
                    change({
                      ...entry,
                      weight: "",
                      assistance: "",
                      machine: next ? { id: next.id, name: next.name } : undefined,
                    });
                  }}
                >
                  <option value="">Unspecified</option>
                  {prefs.setups.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <p>
                {increment ? `Increment · ${increment} kg` : "Increment unknown"} · Switching clears
                the load.
              </p>
              {setup?.notes && <p className="text-ink">{setup.notes}</p>}
            </div>
          )}
          <label className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 text-label font-medium text-muted">
            Load type
            <select
              className="max-w-full min-w-0 rounded-control bg-raised px-3 text-ink"
              value={type}
              onChange={(event) =>
                change({
                  ...entry,
                  assisted: event.target.value === "assisted",
                  perHand: event.target.value === "per hand",
                })
              }
            >
              {(!dumbbell || exercise.unit === "reps-per-leg") && (
                <option value="total">Total load</option>
              )}
              {(dumbbell || exercise.unit === "reps-per-leg") && (
                <option value="per hand">Per hand</option>
              )}
              <option value="assisted">Assistance</option>
            </select>
          </label>
          <div className="set-values grid items-start gap-3">
            <Field
              label={
                entry.assisted
                  ? "Assistance (kg)"
                  : dumbbell && type === "per hand"
                    ? "Weight (kg per DB)"
                    : entry.perHand
                      ? "Weight (kg per hand)"
                      : "Weight (kg)"
              }
              name={loadField}
              inputMode="decimal"
              autoComplete="off"
              value={entry[loadField] ?? ""}
              error={errors[loadField]}
              onChange={(event) => change({ ...entry, [loadField]: event.target.value })}
            />
            <Field
              label={both ? `${unit} · left` : unit}
              name="amount"
              inputMode="numeric"
              autoComplete="off"
              value={entry.amount}
              error={errors.amount}
              onChange={(event) => change({ ...entry, amount: event.target.value })}
            />
            {both && (
              <Field
                label={`${unit} · right`}
                name="right"
                inputMode="numeric"
                autoComplete="off"
                value={entry.right ?? ""}
                error={errors.right}
                onChange={(event) => change({ ...entry, right: event.target.value })}
              />
            )}
          </div>
          {increment && (
            <div className="flex flex-wrap gap-2">
              {[-1, 1].map((sign) => {
                const text = entry[loadField]?.trim().replace(",", ".");
                const next = Number((Number(text) + sign * increment).toFixed(6));
                return (
                  <Button
                    key={sign}
                    variant="secondary"
                    disabled={
                      !text || !Number.isFinite(next) || next < (entry.assisted ? 0.001 : 0)
                    }
                    onClick={() => change({ ...entry, [loadField]: String(next) })}
                  >
                    {sign < 0 ? "−" : "+"}
                    {increment} kg
                  </Button>
                );
              })}
            </div>
          )}
          {(both || unit === "Seconds" || bodyweight) && (
            <p className="text-label text-muted">
              {both && "Both sides count as one set. "}
              {unit === "Seconds" && "Enter hold times manually. "}
              {bodyweight && "Use 0 kg for bodyweight."}
            </p>
          )}
          <fieldset className="min-w-0">
            <legend className="mb-2 font-medium">
              Reps in reserve (RIR){warmup ? " · optional" : ""}
            </legend>
            <div className="rir-options grid gap-2">
              {rirOptions.map((value) => (
                <label
                  key={value}
                  className="flex min-h-touch min-w-touch items-center justify-center gap-1 rounded-control border border-outline font-semibold hover:bg-raised has-checked:border-aqua has-checked:bg-aqua has-checked:text-on-aqua has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
                >
                  <input
                    type="radio"
                    name="rir"
                    className="sr-only"
                    value={value}
                    aria-invalid={errors.rir ? true : undefined}
                    aria-describedby={errors.rir ? groupId : undefined}
                    checked={entry.rir === value}
                    onChange={() => change({ ...entry, rir: value })}
                  />
                  {entry.rir === value && <Icon src={check} size={18} />}
                  {value}
                </label>
              ))}
            </div>
            {errors.rir && (
              <p id={groupId} role="alert" className="mt-2 text-label text-error">
                {errors.rir}
              </p>
            )}
          </fieldset>
          <Button type="submit" className="w-full text-base">
            {warmup ? "Save warm-up" : "Complete set"}
          </Button>
        </fieldset>
      </form>
      {!focused && !saving && (
        <Link
          className="mt-2 inline-flex min-h-touch items-center font-semibold text-aqua"
          to={`/train/library?exercise=${encodeURIComponent(exercise.exerciseId)}`}
          state={{ workout: true }}
        >
          Exercise details & equipment
        </Link>
      )}
    </Card>
  );
}
