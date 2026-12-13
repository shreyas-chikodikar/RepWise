import type { Entry, LoggedSet, WorkoutLog } from "./log";
import { type Plan, reorder, selectExercise } from "./plan";
import type { Prescription } from "./programme";

// All changes are keyed by snapshot row, even when two rows use the same movement.
type Preset = Pick<LoggedSet, "exerciseId" | "machine" | "load">;
interface Adjustment {
  presets?: Readonly<Record<number, Preset>>;
  exerciseId?: string;
  extra?: number;
  skipped?: boolean;
  warming?: boolean;
  correction?: { number: number; exerciseId: string; resumeWarmup: boolean };
}
export interface Layout {
  order?: readonly string[];
  rows?: Readonly<Record<string, Adjustment>>;
  active?: string;
  focus?: boolean;
}
export type Command =
  | { type: "focus" }
  | { type: "correct"; index: number }
  | { type: "move"; rowId: string; delta: -1 | 1 }
  | { type: "swap"; rowId: string; exerciseId: string }
  | {
      type:
        | "jump"
        | "omit"
        | "restore"
        | "warmup"
        | "cancelWarmup"
        | "clearCorrection"
        | "extra"
        | "removeExtra";
      rowId: string;
    };

export function exerciseName(row: Prescription, id: string) {
  return row.choices.find((c) => c.exerciseId === id)?.name ?? id;
}

export function workout(plan: Plan, log: WorkoutLog, completed: number) {
  let offset = 0;
  // Old drafts can contain an aggregate count without individual records.
  let legacy = completed - log.sets.filter((s) => !s.warmup).length;
  const order = log.layout?.order;
  const rows = plan.rows
    .map((original, index) => {
      const start = offset;
      offset += original.sets;
      const prior = Math.min(original.sets, Math.max(0, legacy));
      legacy -= prior;
      const settings = log.layout?.rows?.[original.id] ?? {};
      const records = log.sets.filter((s) => s.rowId === original.id);
      const working = records.filter((s) => !s.warmup);
      const saved = new Set(working.map((s) => s.number));
      let next = prior + 1;
      while (saved.has(next)) next++;
      const target = original.sets + (settings.extra ?? 0);
      const correction = settings.correction;
      const warmup = !!settings.warming;
      const number =
        correction?.number ??
        (warmup
          ? 1 + records.reduce((max, s) => (s.warmup ? Math.max(max, s.number) : max), 0)
          : next);
      const preset = correction ? undefined : settings.presets?.[warmup ? next : number];
      const choice = correction?.exerciseId ?? preset?.exerciseId ?? settings.exerciseId;
      const row = choice ? selectExercise(original, choice) : original;
      const exercise = row.choices[0];
      if (!exercise) throw new Error("Missing exercise");
      // Preserve Step 8 input keys. Alternate movements get their own drafts.
      const slot = warmup
        ? `warmup-${number}`
        : number > original.sets
          ? `extra-${number}`
          : String(start + number - 1);
      const key =
        !warmup && number <= original.sets && exercise === original.choices[0]
          ? slot
          : JSON.stringify([original.id, exercise.exerciseId, slot]);
      const done = prior + working.length;
      const remaining = target - done;
      const rank = order?.indexOf(original.id) ?? -1;
      return {
        row,
        original,
        slot: plan.slot,
        settings,
        preset,
        exercise,
        number,
        warmup,
        target,
        done,
        remaining,
        key,
        pending: !settings.skipped && (remaining > 0 || warmup),
        records,
        rank: rank < 0 ? plan.rows.length + index : rank,
      };
    })
    .sort((a, b) => a.rank - b.rank)
    .map((row, index) => ({ ...row, index }));
  const current =
    rows.find((r) => r.pending && r.row.id === log.layout?.active) ?? rows.find((r) => r.pending);
  const skipped = rows.reduce((n, r) => n + (r.settings.skipped ? r.remaining : 0), 0);
  const total = rows.reduce((n, r) => n + r.target, 0);
  return { rows, current, skipped, total };
}
export type Workout = ReturnType<typeof workout>;
export type Position = Workout["rows"][number];

function adjust(log: WorkoutLog, id: string, settings: Adjustment, active?: string): WorkoutLog {
  return {
    ...log,
    layout: { ...log.layout, active, rows: { ...log.layout?.rows, [id]: settings } },
  };
}

export function advance(plan: Plan, log: WorkoutLog, completed: number, current: Position) {
  const next = adjust(
    log,
    current.row.id,
    {
      ...current.settings,
      warming: current.settings.correction?.resumeWarmup,
      correction: undefined,
    },
    current.row.id,
  );
  const { rows } = workout(plan, next, completed);
  const active = rows.slice(current.index).find((r) => r.pending) ?? rows.find((r) => r.pending);
  return { ...next, layout: { ...next.layout, active: active?.row.id } };
}

export function restoreEntry(set: LoggedSet): Entry {
  return {
    ...(set.machine && { machine: set.machine }),
    weight: String(set.kg),
    amount: String(set.amount),
    rir: set.rir,
    ...(set.right !== undefined && { right: String(set.right) }),
    ...(set.assistanceKg !== undefined && { assisted: true, assistance: String(set.assistanceKg) }),
    ...(set.load === "total" && set.unit === "reps-per-leg" && { perHand: false }),
    ...(set.load === "per hand" &&
      (set.unit === "reps-per-leg" || set.exerciseId.startsWith("custom-")) && { perHand: true }),
  };
}

export function manage(plan: Plan, log: WorkoutLog, completed: number, command: Command) {
  const { rows, current } = workout(plan, log, completed);
  if (command.type === "focus")
    return { ...log, layout: { ...log.layout, focus: !log.layout?.focus } };
  if (command.type === "correct") {
    const set = log.sets[command.index];
    const target = rows.find((r) => r.row.id === set?.rowId);
    if (!set || !target || target.settings.correction || (set.warmup && target.settings.warming))
      throw new Error("Finish the current correction first");
    const next = adjust(
      { ...log, sets: log.sets.filter((s) => s !== set) },
      set.rowId,
      {
        ...target.settings,
        skipped: false,
        warming: !!set.warmup,
        correction: { number: set.number, exerciseId: set.exerciseId, resumeWarmup: target.warmup },
      },
      set.rowId,
    );
    const selected = workout(plan, next, completed - Number(!set.warmup)).current;
    if (!selected) throw new Error("Missing set");
    return { ...next, unfinished: { ...next.unfinished, [selected.key]: restoreEntry(set) } };
  }
  const target = rows.find((r) => r.row.id === command.rowId);
  if (!target) throw new Error("Unknown exercise");
  const { row, settings, index, pending, remaining, target: count } = target;
  const active = current?.row.id;
  const update = (change: Adjustment, select = active) =>
    adjust(log, row.id, { ...settings, ...change }, select);
  switch (command.type) {
    case "move": {
      const moved = reorder(
        rows.map((r) => r.row),
        index,
        command.delta,
      );
      return { ...log, layout: { ...log.layout, active, order: moved.map((r) => r.id) } };
    }
    case "jump":
      if (pending) return update({}, row.id);
      break;
    case "omit":
      if (pending) return update({ skipped: true });
      break;
    case "restore":
      if (settings.skipped) return update({ skipped: false }, row.id);
      break;
    case "warmup":
      if (pending && !settings.warming && !settings.correction)
        return update({ warming: true }, row.id);
      break;
    case "cancelWarmup":
      if (settings.warming && !settings.correction) return update({ warming: false });
      break;
    case "clearCorrection": {
      if (!settings.correction) break;
      const unfinished = { ...log.unfinished };
      delete unfinished[target.key];
      const dropExtra = !target.warmup && settings.extra && target.number === count;
      const next = update({
        correction: undefined,
        warming: settings.correction.resumeWarmup,
        extra: dropExtra ? (settings.extra ?? 0) - 1 : settings.extra,
      });
      return { ...next, unfinished };
    }
    case "extra":
      if (!settings.skipped) return update({ extra: (settings.extra ?? 0) + 1 }, row.id);
      break;
    case "removeExtra":
      if (
        settings.extra &&
        !target.records.some((s) => !s.warmup && s.number === count) &&
        settings.correction?.number !== count
      )
        return update({ extra: settings.extra - 1 });
      break;
    case "swap":
      if (pending && remaining && !settings.correction) {
        selectExercise(row, command.exerciseId);
        return update({ exerciseId: command.exerciseId, presets: undefined }, row.id);
      }
  }
  throw new Error("This change is unavailable");
}
