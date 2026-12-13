import { muscles, type Exercise, type Muscle } from "./catalogue";
import { localDay, offsetDay } from "./dates";
import { catalogue, type Library } from "./library";
import { emptyName } from "./plan";
import { slots } from "./programme";
import { newestFirst, type SessionData } from "./review";

export type Period = { weeks: number } | { rotation: number };

export function savedThrough(history: readonly SessionData[], today: string) {
  return history
    .filter((s) => s.status !== "draft" && s.completedWorkingSets > 0 && s.day <= today)
    .sort(newestFirst);
}

// This is a view of performed slots. Neither corrections nor viewing a rotation
// can advance the user's saved selection. Sessions arrive newest first.
export function rotations(saved: readonly SessionData[]) {
  const groups: SessionData[][] = [];
  let expected: number | undefined;
  for (const session of [...saved].reverse()) {
    const slot = session.snapshot.slot;
    if (slot === emptyName || session.status !== "complete") continue;
    const index = slots.indexOf(slot);
    if (expected !== undefined && index !== expected) continue;
    let current = groups.at(-1);
    if (!current || current.length === slots.length) {
      current = [];
      groups.push(current);
    }
    current.push(session);
    expected = (index + 1) % slots.length;
  }
  return groups.reverse();
}

export function calendarWeeks(today: Date, count: number, saved: readonly SessionData[]) {
  const monday = offsetDay(today, -((today.getDay() + 6) % 7));
  const end = localDay(today);
  return Array.from({ length: count }, (_, index) => {
    const start = localDay(offsetDay(monday, -7 * index));
    const through = index === 0 ? end : localDay(offsetDay(monday, 6 - 7 * index));
    const sessions = saved.filter((s) => s.day >= start && s.day <= through);
    return { start, through, sessions };
  });
}

export function trainingTotals(sessions: readonly SessionData[], profiles: Map<string, Exercise>) {
  const volume = new Map(muscles.map((muscle) => [muscle, { muscle, direct: 0, indirect: 0 }]));
  const sore = new Set<Muscle>();
  const checks = {
    sleep: { answered: 0, flags: 0 },
    energy: { answered: 0, flags: 0 },
    soreness: { answered: 0, flags: 0 },
  };
  let sets = 0,
    unmapped = 0,
    unsure = 0,
    missing = 0,
    bounded = 0,
    exact = 0,
    sum = 0,
    partial = 0;
  for (const session of sessions) {
    if (session.status === "partial") partial++;
    const answers = session.log?.phase === "answered" ? session.log.checkIn : undefined;
    if (answers) {
      for (const field of ["sleep", "energy", "soreness"] as const) {
        const answer = answers[field];
        if (!answer) continue;
        checks[field].answered++;
        if (answer === { sleep: "Poor", energy: "Low", soreness: "High" }[field])
          checks[field].flags++;
      }
      if (answers.soreness === "Mild" || answers.soreness === "High")
        for (const muscle of answers.muscles) sore.add(muscle);
    }
    let logged = 0;
    for (const set of session.log?.sets ?? []) {
      if (set.warmup) continue;
      logged++;
      const exercise = profiles.get(set.exerciseId);
      if (exercise) {
        const primary = volume.get(exercise.primary);
        if (primary) primary.direct++;
        for (const muscle of new Set(exercise.secondary)) {
          const secondary = volume.get(muscle);
          if (secondary) secondary.indirect++;
        }
      } else unmapped++;
      if (set.rir === "Unsure") unsure++;
      else if (set.rir === "5+") bounded++;
      else if (set.rir === undefined) missing++;
      else {
        sum += Number(set.rir);
        exact++;
      }
    }
    const legacy = Math.max(0, session.completedWorkingSets - logged);
    sets += logged + legacy;
    missing += legacy;
    unmapped += legacy;
  }
  return {
    sets,
    partial,
    unmapped,
    volume: [...volume.values()],
    checks,
    sore: [...sore],
    effort: { exact, average: exact ? sum / exact : null, bounded, unsure, missing },
  };
}

export function trainingReport(
  history: readonly SessionData[],
  library: Library | undefined,
  today: Date,
  period: Period,
) {
  const saved = savedThrough(history, localDay(today));
  const profiles = new Map(catalogue(library).map((e) => [e.id, e]));
  const groups = rotations(saved);
  const weeks =
    "weeks" in period
      ? calendarWeeks(today, period.weeks, saved).map((week) => ({
          ...week,
          volume: trainingTotals(week.sessions, profiles).volume,
        }))
      : [];
  const sessions =
    "rotation" in period
      ? [...(groups[period.rotation] ?? [])].reverse()
      : weeks.flatMap((w) => w.sessions);
  return { sessions, groups, weeks, profiles, saved, ...trainingTotals(sessions, profiles) };
}
export type TrainingReport = ReturnType<typeof trainingReport>;
