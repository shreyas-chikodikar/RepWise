import { initialLog, loadType, type LoggedSet, type WorkoutLog } from "./log";
import { emptyName, type Plan } from "./plan";
import { type Slot, slots } from "./programme";
import { exerciseName, workout } from "./workout";

interface SessionData {
  snapshot: Plan;
  log?: WorkoutLog;
  completedWorkingSets: number;
  changedAt: string;
  finishedAt?: string;
  day: string;
}

export function latestSession<T extends SessionData>(history: readonly T[]) {
  let latest: T | undefined;
  for (const session of history) {
    if (
      session.completedWorkingSets &&
      (!latest ||
        (session.finishedAt ?? session.changedAt) > (latest.finishedAt ?? latest.changedAt))
    )
      latest = session;
  }
  return latest;
}

export function finishPlan(session: SessionData, next: Slot | null, previous?: SessionData) {
  const log = session.log ?? initialLog;
  const model = workout(session.snapshot, log, session.completedWorkingSets);
  const slot = session.snapshot.slot;
  const working = log.sets.filter((s) => !s.warmup);
  const status: "complete" | "partial" =
    model.total && session.completedWorkingSets === model.total ? "complete" : "partial";
  const repeat = previous?.snapshot.slot === slot && slot !== next;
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
      : (set.load ?? loadType({}, set.exerciseId)) === "per hand"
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
  function include(data: SessionData, current: boolean) {
    if (data.snapshot.slot !== session.snapshot.slot) return;
    for (const set of data.log?.sets ?? []) {
      if (set.warmup) continue;
      const target = targetFor(data.snapshot, set);
      if (!target) continue;
      const key = JSON.stringify([
        set.exerciseId,
        set.machine?.id,
        set.unit,
        target,
        set.load ?? loadType({}, set.exerciseId),
      ]);
      const last = prior.get(key + set.number);
      if (current) {
        if (last) comparisons.set(set, last);
      } else if (!last || last.set.savedAt < set.savedAt) {
        prior.set(key + set.number, { set, day: data.day });
      }
      for (const metric of metrics(set)) {
        const id = key + metric.label;
        const best = metric.lower ? Math.min : Math.max;
        const before = bests.get(id);
        if (!current) {
          bests.set(id, best(before ?? metric.value, metric.value));
        } else if (before !== undefined && before !== best(before, metric.value)) {
          const row = data.snapshot.rows.find((r) => r.id === set.rowId);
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
  }
  for (const past of history) include(past, false);
  include(session, true);
  return { records: [...records.values()], comparisons };
}
