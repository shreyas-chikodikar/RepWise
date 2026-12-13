import { useState } from "react";
import { equipment, methods, muscles, type Exercise, type Muscle } from "../../domain/catalogue";
import {
  catalogue,
  parseIncrement,
  type Library,
  type LibraryEdit,
  type Setup,
} from "../../domain/library";
import { unitNames } from "../../domain/log";
import { Button } from "../../shared/Actions";
import { Chip, Field } from "../../shared/Fields";
import { Overlay } from "../../shared/Overlay";

export function Select<T extends string>({
  label,
  options,
  value,
  change,
  format,
}: {
  label: string;
  options: readonly T[];
  value: T;
  change: (value: T) => void;
  format?: (value: T) => string;
}) {
  return (
    <label className="grid min-w-0 gap-1 font-medium">
      {label}
      <select
        className="w-full min-w-0 rounded-control border border-outline bg-canvas px-3"
        value={value}
        onChange={(e) => {
          const option = options.find((v) => v === e.target.value);
          if (option !== undefined) change(option);
        }}
      >
        {options.map((o) => (
          <option key={o} value={o}>
            {format ? format(o) : o}
          </option>
        ))}
      </select>
    </label>
  );
}

interface FormProps {
  library: Library;
  busy: boolean;
  error: string;
  close: () => void;
  save: (edit: LibraryEdit) => void;
}
function Notes({
  label,
  value,
  change,
}: {
  label: string;
  value: string;
  change: (value: string) => void;
}) {
  return (
    <label className="grid min-w-0 gap-1 font-medium">
      {label}
      <textarea
        className="w-full rounded-control border border-outline bg-canvas p-3"
        maxLength={500}
        rows={3}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}

export function CreateExercise({ library, busy, error, close, save }: FormProps) {
  const [exercise, set] = useState<Exercise>(() => ({
    id: `custom-${crypto.randomUUID()}`,
    name: "",
    primary: "Chest",
    secondary: [],
    equipment: "Machine",
    unit: "reps",
    method: "Reps then load",
    setup: "",
  }));
  const [attempted, attempt] = useState(false);
  const name = exercise.name.trim().replace(/\s+/g, " ");
  const invalid = !name
    ? "Enter an exercise name."
    : catalogue(library).some((e) => e.name.toLowerCase() === name.toLowerCase())
      ? "Choose a different name for this variation."
      : undefined;
  const secondary = exercise.secondary;
  function toggle(muscle: Muscle, selected: boolean) {
    set({
      ...exercise,
      secondary: selected ? [...secondary, muscle] : secondary.filter((m) => m !== muscle),
    });
  }
  return (
    <Overlay title="Custom exercise" onDismiss={close} sheet>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          attempt(true);
          if (invalid) {
            e.currentTarget.querySelector("input")?.focus();
            return;
          }
          save({ type: "create", exercise: { ...exercise, name, setup: exercise.setup.trim() } });
        }}
      >
        <fieldset className="grid min-w-0 grid-cols-1 gap-4" disabled={busy}>
          <Field
            label="Exercise name"
            maxLength={80}
            value={exercise.name}
            error={attempted ? invalid : undefined}
            onChange={(e) => set({ ...exercise, name: e.target.value })}
          />
          <Select
            label="Equipment type"
            options={equipment}
            value={exercise.equipment}
            change={(equipment) => set({ ...exercise, equipment })}
          />
          <Select
            label="Primary muscle"
            options={muscles}
            value={exercise.primary}
            change={(primary) =>
              set({ ...exercise, primary, secondary: secondary.filter((m) => m !== primary) })
            }
          />
          <fieldset className="min-w-0">
            <legend className="mb-2 font-medium">Secondary muscles · optional</legend>
            <div className="flex flex-wrap gap-2">
              {muscles
                .filter((m) => m !== exercise.primary)
                .map((m) => (
                  <Chip
                    key={m}
                    label={m}
                    selected={secondary.includes(m)}
                    onChange={(selected) => toggle(m, selected)}
                  />
                ))}
            </div>
          </fieldset>
          <Select
            label="Target unit"
            options={["reps", "reps-per-leg", "seconds", "seconds-per-side"] as const}
            value={exercise.unit}
            format={(u) => unitNames[u]}
            change={(unit) =>
              set({
                ...exercise,
                unit,
                method: unit.startsWith("seconds") ? "Time then difficulty" : "Reps then load",
              })
            }
          />
          <Select
            label="Progression method"
            options={methods}
            value={exercise.method}
            change={(method) => set({ ...exercise, method })}
          />
          <Notes
            label="Setup instructions · optional"
            value={exercise.setup}
            change={(setup) => set({ ...exercise, setup })}
          />
          {error && (
            <p role="alert" className="text-error">
              {error}
            </p>
          )}
          <Button type="submit">Create exercise</Button>
        </fieldset>
      </form>
    </Overlay>
  );
}

export function EquipmentForm({
  library,
  id,
  initial,
  busy,
  error,
  close,
  save,
}: FormProps & { id: string; initial?: Setup }) {
  const [name, rename] = useState(initial?.name ?? "");
  const [notes, change] = useState(initial?.notes ?? "");
  const [step, setStep] = useState(initial?.increment?.toString() ?? "");
  const [attempted, attempt] = useState(false);
  const clean = name.trim().replace(/\s+/g, " ");
  const increment = parseIncrement(step);
  const invalid = !clean
    ? "Enter a name for this setup."
    : library.preferences[id]?.setups?.some(
          (s) => s.id !== initial?.id && s.name.toLowerCase() === clean.toLowerCase(),
        )
      ? "Give each setup a different name."
      : undefined;
  return (
    <Overlay title={initial ? "Edit equipment" : "Add equipment"} onDismiss={close} sheet>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          attempt(true);
          if (invalid || increment === null) {
            e.currentTarget.querySelectorAll("input")[invalid ? 0 : 1]?.focus();
            return;
          }
          save({
            type: "setup",
            id,
            setup: {
              id: initial?.id ?? crypto.randomUUID(),
              name: clean,
              increment,
              notes: notes.trim(),
            },
          });
        }}
      >
        <fieldset disabled={busy} className="grid min-w-0 grid-cols-1 gap-4">
          <p className="text-muted">
            {initial
              ? "Editing keeps the same history. Add equipment for a different machine."
              : "Give each machine or setup a name to track its performance separately."}{" "}
            Saving makes it the default for new workouts.
          </p>
          <Field
            label="Machine or setup name"
            placeholder="e.g. Row machine 2"
            value={name}
            maxLength={60}
            error={attempted ? invalid : undefined}
            onChange={(e) => rename(e.target.value)}
          />
          <Field
            label="Load increment (kg)"
            hint="Leave blank if unknown or uneven. Use kg per hand for dumbbells."
            inputMode="decimal"
            value={step}
            error={
              attempted && increment === null
                ? "Enter a positive increment with up to 3 decimal places."
                : undefined
            }
            onChange={(e) => setStep(e.target.value)}
          />
          <Notes label="Setup notes · optional" value={notes} change={change} />
          {error && (
            <p role="alert" className="text-error">
              {error}
            </p>
          )}
          <Button type="submit">Save equipment</Button>
        </fieldset>
      </form>
    </Overlay>
  );
}
