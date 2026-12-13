import { baseline, type Prescription, type Slot, summarise, type Template } from "./programme";

export const emptyName = "Empty workout";
export interface CustomPlan {
  readonly slot: typeof emptyName;
  readonly revision: 0;
  readonly effectiveDay: string;
  readonly rows: readonly Prescription[];
}
export type Plan = Template | CustomPlan;

// A null selection deliberately leaves out an optional row for this session.
export type Changes = Readonly<Record<string, string | null>>;
export type StartPlan =
  | { slot: Slot; revision: number; changes: Changes }
  | { slot: typeof emptyName };

export function selectExercise(row: Prescription, exerciseId: string): Prescription {
  const choice = row.choices.find((c) => c.exerciseId === exerciseId);
  if (!choice) throw new Error("Invalid exercise choice");
  return { ...row, choices: [choice, ...row.choices.filter((c) => c !== choice)] };
}

export function prepare(template: Template, changes: Changes): Template {
  for (const key of Object.keys(changes)) {
    if (!template.rows.some((r) => r.id === key)) throw new Error("Unknown exercise row");
  }
  const rows = template.rows.flatMap((row) => {
    const choice = changes[row.id];
    if (choice === null) {
      if (!row.optional) throw new Error("Cannot omit a required exercise");
      return [];
    }
    return [choice === undefined ? row : selectExercise(row, choice)];
  });
  const result = { ...template, rows };
  summarise(result);
  return result;
}

export function setCount(rows: readonly Prescription[]) {
  return rows.reduce((sum, row) => sum + row.sets, 0);
}

export function reorder(rows: readonly Prescription[], from: number, delta: -1 | 1) {
  const copy = [...rows];
  const row = copy[from];
  const sibling = copy[from + delta];
  if (!row || !sibling) return rows;
  copy[from + delta] = row;
  copy[from] = sibling;
  return copy;
}

export function prescription(row: Prescription) {
  const option = row.choices[0];
  if (!option) throw new Error("Missing exercise");
  const unit = {
    reps: "reps",
    seconds: "sec",
    "seconds-per-side": "sec per side",
    "reps-per-leg": "reps per leg",
  }[option.unit];
  const [min, max] = option.target;
  return `${row.sets} × ${min === max ? min : `${min}–${max}`} ${unit}`;
}

export function effort(row: Prescription) {
  const [min, max] = row.rir;
  return min === max ? String(min) : `${min}–${max}`;
}

// Empty sessions can borrow a baseline exercise with its original prescription.
export const choices = new Map<string, Prescription>();
for (const template of baseline) {
  for (const row of template.rows) {
    for (const option of row.choices) {
      if (!choices.has(option.exerciseId))
        choices.set(option.exerciseId, { ...row, optional: false, choices: [option] });
    }
  }
}
