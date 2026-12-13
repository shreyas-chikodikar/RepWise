import { initialLog, loadType, type LoggedSet, type WorkoutLog } from "./log";
import { emptyName, type Plan } from "./plan";
import { type Slot, slots } from "./programme";
import { exerciseName, workout } from "./workout";

export interface SessionData {
  id: string;
  status: "draft" | "complete" | "partial";
  repeatedFrom?: string;
  snapshot: Plan;
  log?: WorkoutLog;
  completedWorkingSets: number;
  changedAt: string;
  finishedAt?: string;
  day: string;
}

// The last actual entry is a stable fallback for pre-finish timestamp records.
function timestamp(session: SessionData) {
  return session.finishedAt ?? session.log?.sets.at(-1)?.savedAt ?? session.changedAt;
}
export function newestFirst(a: SessionData, b: SessionData) {
  return (
    b.day.localeCompare(a.day) ||
    timestamp(b).localeCompare(timestamp(a)) ||
    b.id.localeCompare(a.id)
  );
}

export function latestSession<T extends SessionData>(history: readonly T[]) {
  return history.filter((s) => s.status !== "draft" && s.completedWorkingSets).sort(newestFirst)[0];
}

export interface Match {
  slot: Plan["slot"];
  exerciseId: string;
  machineId?: string;
  unit: LoggedSet["unit"];
  load: NonNullable<LoggedSet["load"]>;
  target: readonly [number, number];
  rir: readonly [number, number];
}
export function matchKey({ slot, exerciseId, machineId, unit, load, target, rir }: Match) {
  return JSON.stringify([slot, exerciseId, machineId, unit, load, target, rir]);
}
export function savedLoad(set: LoggedSet) {
  return set.assistanceKg !== undefined ? "assisted" : (set.load ?? loadType({}, set.exerciseId));
}
function comparable(plan: Plan, set: LoggedSet) {
  const row = plan.rows.find((r) => r.id === set.rowId);
  const target = row?.choices.find((c) => c.exerciseId === set.exerciseId)?.target;
  if (set.warmup || !target || !row) return;
  const load = savedLoad(set);
  return {
    target,
    load,
    key: matchKey({
      slot: plan.slot,
      exerciseId: set.exerciseId,
      machineId: set.machine?.id,
      unit: set.unit,
      load,
      target,
      rir: row.rir,
    }),
  };
}

// Newest first, including the latest occurrence when a movement appears twice.
export function* workingHistory(history: readonly SessionData[], before?: SessionData) {
  const sessions = history.filter(
    (s) =>
      s.status !== "draft" &&
      (!before ||
        (s.id !== before.id &&
          (before.status === "draft" ? s.day <= before.day : newestFirst(s, before) > 0))),
  );
  for (const session of sessions.sort(newestFirst)) {
    for (const set of [...(session.log?.sets ?? [])].reverse()) {
      const match = comparable(session.snapshot, set);
      if (match) yield { ...match, session, set };
    }
  }
}
export function finishPlan(session: SessionData, next: Slot | null, previous?: SessionData) {
  const log = session.log ?? initialLog;
  const model = workout(session.snapshot, log, session.completedWorkingSets);
  const slot = session.snapshot.slot;
  const working = log.sets.filter((s) => !s.warmup);
  const status: "complete" | "partial" =
    model.total && session.completedWorkingSets === model.total ? "complete" : "partial";
  const repeat = (!!session.repeatedFrom || previous?.snapshot.slot === slot) && slot !== next;
  const preserve = status === "partial" || slot === emptyName || repeat;
  const following =
    slot === emptyName ? next : (slots[(slots.indexOf(slot) + 1) % slots.length] ?? null);
  const defaultNext = preserve ? next : following;
  const selected = log.review?.override ?? defaultNext;
  if (selected !== null && !slots.includes(selected)) throw new Error("Invalid next workout");
  return {
    model,
    status,
    defaultNext,
    following,
    selected,
    preserve,
    repeat,
    working,
    warmups: log.sets.length - working.length,
    remaining: model.total - session.completedWorkingSets - model.skipped,
    unfinished: Object.values(log.unfinished).some(
      (entry) => entry.weight || entry.amount || entry.right || entry.assistance || entry.rir,
    ),
  };
}

export function targetFor(plan: Plan, set: LoggedSet) {
  return plan.rows
    .find((r) => r.id === set.rowId)
    ?.choices.find((c) => c.exerciseId === set.exerciseId)?.target;
}

interface RecordChange {
  exercise: string;
  label: string;
  before: number;
  after: number;
  unit: string;
}

export function metrics(set: LoggedSet) {
  const unit = set.unit.startsWith("seconds") ? "sec" : "reps";
  const perSide = set.right !== undefined ? " per side" : "";
  const load = set.assistanceKg ?? set.kg;
  const kg =
    set.assistanceKg !== undefined
      ? "kg assistance"
      : savedLoad(set) === "per hand"
        ? "kg per hand"
        : "kg";
  const amount = Math.min(set.amount, set.right ?? set.amount);
  const values = [
    {
      label: `Best ${unit === "sec" ? "hold" : "reps"} at ${load} ${kg}`,
      value: amount,
      unit: unit + perSide,
      lower: false,
    },
  ];
  if (set.assistanceKg !== undefined) {
    values.push({
      label: `Least assistance for ${amount} ${unit}${perSide}`,
      value: load,
      unit: "kg",
      lower: true,
    });
  } else {
    values.push(
      { label: "Heaviest load", value: load, unit: kg, lower: false },
      { label: `Best load for ${amount} ${unit}${perSide}`, value: load, unit: kg, lower: false },
    );
  }
  return values;
}

export function difference(current: LoggedSet, prior: LoggedSet) {
  const changes: string[] = [];
  const unit = current.unit.startsWith("seconds") ? "sec" : "reps";
  function add(delta: number, label: string) {
    if (delta) changes.push(`${delta > 0 ? "+" : ""}${Number(delta.toFixed(6))} ${label}`);
  }
  const load = (current.assistanceKg ?? current.kg) - (prior.assistanceKg ?? prior.kg);
  add(load, current.assistanceKg === undefined ? "kg" : "kg assistance");
  if (current.right !== undefined && prior.right !== undefined) {
    add(current.amount - prior.amount, `${unit} left`);
    add(current.right - prior.right, `${unit} right`);
  } else if (current.right === prior.right) {
    add(current.amount - prior.amount, unit);
  } else return "";
  return changes.join(" · ") || "Same load and result";
}

// Derive changes from comparable saved working sets. First observations are baselines.
export function compareWorkout(session: SessionData, history: readonly SessionData[]) {
  const prior = new Map<string, { set: LoggedSet; day: string }>();
  const bests = new Map<string, number>();
  const records = new Map<string, RecordChange>();
  const comparisons = new Map<LoggedSet, { set: LoggedSet; day: string }>();
  for (const { key, set, session: past } of workingHistory(history, session)) {
    if (past.snapshot.slot !== session.snapshot.slot) continue;
    if (!prior.has(key + set.number)) prior.set(key + set.number, { set, day: past.day });
    for (const metric of metrics(set)) {
      const id = key + metric.label;
      const best = metric.lower ? Math.min : Math.max;
      bests.set(id, best(bests.get(id) ?? metric.value, metric.value));
    }
  }
  for (const set of session.log?.sets ?? []) {
    const match = comparable(session.snapshot, set);
    if (!match) continue;
    const { key } = match;
    const last = prior.get(key + set.number);
    if (last) comparisons.set(set, last);
    for (const metric of metrics(set)) {
      const id = key + metric.label;
      const best = metric.lower ? Math.min : Math.max;
      const before = bests.get(id);
      if (before !== undefined && before !== best(before, metric.value)) {
        const row = session.snapshot.rows.find((r) => r.id === set.rowId);
        if (!row) continue;
        const after = best(records.get(id)?.after ?? metric.value, metric.value);
        records.set(id, {
          exercise: [exerciseName(row, set.exerciseId), set.machine?.name]
            .filter(Boolean)
            .join(" · "),
          label: metric.label,
          before,
          after,
          unit: metric.unit,
        });
      }
    }
  }

  return { records: [...records.values()], comparisons };
}

// Results are newest first so tied records retain the most recent date.
export function personalRecords(results: readonly { set: LoggedSet; day: string }[]) {
  const records = new Map<string, { value: number; unit: string; day: string }>();
  for (const { set, day } of results) {
    for (const m of metrics(set)) {
      if (set.kg === 0 && m.unit === "kg" && set.assistanceKg === undefined) continue;
      const best = records.get(m.label);
      if (!best || (m.lower ? m.value < best.value : m.value > best.value))
        records.set(m.label, { ...m, day });
    }
  }
  return records;
}
