import { dumbbells, muscles } from "./catalogue";
import type { Machine } from "./library";
import { advance, type Command, type Layout, manage, workout } from "./workout";
import type { Plan } from "./plan";
import type { Choice, Slot } from "./programme";

export const rirOptions = ["0", "1", "2", "3", "4", "5+", "Unsure"] as const;
type Rir = (typeof rirOptions)[number];
export { dumbbells, muscles };
export interface CheckIn {
  sleep?: "Poor" | "Okay" | "Good";
  energy?: "Low" | "Okay" | "High";
  soreness?: "None" | "Mild" | "High";
  muscles: readonly (typeof muscles)[number][];
}
export interface Entry {
  machine?: Machine;
  weight: string;
  amount: string;
  rir?: Rir;
  right?: string;
  assisted?: boolean;
  assistance?: string;
  perHand?: boolean;
}
export interface LoggedSet {
  machine?: Machine;
  rowId: string;
  exerciseId: string;
  number: number;
  unit: Choice["unit"];
  kg: number;
  amount: number;
  rir?: Rir;
  warmup?: boolean;
  extra?: boolean;
  right?: number;
  assistanceKg?: number;
  load?: "per hand" | "total" | "assisted";
  savedAt: string;
}
export interface ReviewFields {
  note: string;
  override?: Slot;
}
export interface WorkoutLog {
  review?: ReviewFields;
  phase: "asking" | "answered" | "skipped";
  checkIn: CheckIn;
  layout?: Layout;
  unfinished: Readonly<Record<string, Entry>>;
  sets: readonly LoggedSet[];
}
export const initialLog: WorkoutLog = {
  phase: "asking",
  checkIn: { muscles: [] },
  unfinished: {},
  sets: [],
};
export const blank: Entry = { weight: "", amount: "" };

export const unitNames = {
  reps: "Reps",
  "reps-per-leg": "Reps per leg",
  seconds: "Seconds",
  "seconds-per-side": "Seconds per side",
};
export function timed(unit: Choice["unit"]) {
  return unit === "seconds" || unit === "seconds-per-side";
}
export function sided(unit: Choice["unit"]) {
  return unit === "reps-per-leg" || unit === "seconds-per-side";
}

export function loadType(entry: Partial<Entry>, exerciseId: string) {
  if (entry.assisted) return "assisted";
  if (entry.perHand ?? dumbbells.has(exerciseId)) return "per hand";
  return "total";
}
function whole(value: string) {
  return /^\d+$/.test(value.trim()) && Number.isSafeInteger(Number(value)) && Number(value) > 0;
}
export function validateEntry(entry: Entry, unit: Choice["unit"], warmup = false) {
  const errors: Partial<Record<keyof Entry, string>> = {};
  const hold = timed(unit);
  const kg = (entry.assisted ? (entry.assistance ?? "") : entry.weight).trim().replace(",", ".");
  const unloaded = hold && !entry.assisted && !kg;
  if (
    !unloaded &&
    (!/^(?:\d+|\d*\.\d+)$/.test(kg) ||
      Number(kg) > Number.MAX_SAFE_INTEGER ||
      (entry.assisted && !Number(kg)))
  )
    errors[entry.assisted ? "assistance" : "weight"] = entry.assisted
      ? "Enter assistance above 0 kg."
      : "Enter kg as a number, 0 or more.";
  if (!whole(entry.amount))
    errors.amount = `Enter ${unitNames[unit].toLowerCase()} as a whole number above 0.`;
  if (sided(unit) && !whole(entry.right ?? ""))
    errors.right = "Enter a whole number above 0 for the right side.";
  if ((!entry.rir && !warmup && !hold) || (entry.rir && !rirOptions.includes(entry.rir)))
    errors.rir = "Choose RIR or Unsure.";
  return errors;
}

export type Edit =
  | { type: "review"; value: ReviewFields }
  | { type: "checkIn"; value: CheckIn }
  | { type: "entry"; value: Entry };
export type Action = "skip" | "continue" | "complete" | "undo" | Command;
export function isEdit(operation: Edit | Action): operation is Edit {
  return (
    typeof operation !== "string" &&
    (operation.type === "review" || operation.type === "entry" || operation.type === "checkIn")
  );
}
export function editLog(plan: Plan, log: WorkoutLog, completed: number, edit: Edit): WorkoutLog {
  if (edit.type === "review") {
    if (!completed || log.phase === "asking") throw new Error("Log a working set first");
    return { ...log, review: edit.value };
  }
  if (edit.type === "checkIn") {
    if (log.phase !== "asking") throw new Error("Check-in closed");
    return { ...log, checkIn: edit.value };
  }
  const current = workout(plan, log, completed).current;
  if (!current || log.phase === "asking") throw new Error("No set available");
  return { ...log, unfinished: { ...log.unfinished, [current.key]: edit.value } };
}

export function updateLog(
  plan: Plan,
  completed: number,
  log: WorkoutLog,
  operation: Edit | Action,
  now: string,
) {
  if (isEdit(operation)) return { log: editLog(plan, log, completed, operation), completed };
  if (operation === "skip" || operation === "continue") {
    if (log.phase !== "asking") throw new Error("Check-in closed");
    const next: WorkoutLog =
      operation === "skip"
        ? { ...log, phase: "skipped", checkIn: { muscles: [] } }
        : { ...log, phase: "answered" };
    return { log: next, completed };
  }
  if (log.phase === "asking") throw new Error("Check-in still open");
  if (operation !== "complete") {
    const command =
      operation === "undo" ? { type: "correct" as const, index: log.sets.length - 1 } : operation;
    const next = manage(plan, log, completed, command);
    const removed = command.type === "correct" && !log.sets[command.index]?.warmup;
    return { log: next, completed: completed - Number(removed) };
  }
  const current = workout(plan, log, completed).current;
  if (!current) throw new Error("No set available");
  const { key, row, number, exercise, warmup } = current;
  const unfinished = { ...log.unfinished };
  const entry = unfinished[key];
  if (!entry) throw new Error("Invalid set");
  const set = recordEntry(entry, {
    rowId: row.id,
    number,
    exerciseId: exercise.exerciseId,
    unit: exercise.unit,
    ...(warmup && { warmup: true }),
    ...(!warmup && number > row.sets && { extra: true }),
    savedAt: now,
  });
  delete unfinished[key];
  const count = completed + Number(!warmup);
  return {
    log: advance(plan, { ...log, unfinished, sets: [...log.sets, set] }, count, current),
    completed: count,
  };
}

// Corrections replace only actual values. Keep identity, ordering and time.
export function recordEntry(
  entry: Entry,
  identity: Pick<
    LoggedSet,
    "rowId" | "number" | "exerciseId" | "unit" | "warmup" | "extra" | "savedAt"
  >,
): LoggedSet {
  const { rowId, number, exerciseId, unit, warmup, extra, savedAt } = identity;
  if (Object.keys(validateEntry(entry, unit, warmup)).length) throw new Error("Invalid set");
  return {
    rowId,
    number,
    exerciseId,
    unit,
    savedAt,
    ...(warmup && { warmup }),
    ...(extra && { extra }),
    ...(entry.machine && { machine: entry.machine }),
    // A blank timed-hold load means no added weight, like an explicit 0 kg.
    kg: entry.assisted ? 0 : Number(entry.weight.replace(",", ".") || "0"),
    load: loadType(entry, exerciseId),
    ...(entry.assisted && { assistanceKg: Number(entry.assistance?.replace(",", ".")) }),
    ...(sided(unit) && { right: Number(entry.right) }),
    amount: Number(entry.amount),
    rir: entry.rir,
  };
}
