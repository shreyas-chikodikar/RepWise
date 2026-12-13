import type { Exercise } from "./catalogue";
import { catalogue, type Library } from "./library";
import { sided, type LoggedSet } from "./log";
import type { Prescription } from "./programme";
import {
  newestFirst,
  personalRecords,
  savedLoad,
  type SessionData,
  workingHistory,
} from "./review";
import type { TrainingReport } from "./training";

type ProgressInput = Pick<TrainingReport, "profiles" | "sessions" | "saved">;
interface Exposure {
  session: SessionData;
  row: Prescription;
  sets: LoggedSet[];
}
interface Series {
  key: string;
  target: readonly [number, number];
  exposures: Exposure[];
}

export function amount(set: LoggedSet) {
  return Math.min(set.amount, set.right ?? set.amount);
}
export function weight(set: LoggedSet) {
  return set.assistanceKg ?? set.kg;
}
function ordered({ sets }: Exposure) {
  return [...sets].sort((a, b) => a.number - b.number);
}

// A different variant, machine or target can split one row across series.
// Never treat that fragment or a duplicate row as a full prescription.
function full(exposure: Exposure) {
  const { row } = exposure;
  const planned = ordered(exposure).filter((s) => !s.extra);
  const first = planned[0];
  if (!first || planned.some((s) => s.rowId !== row.id)) return false;
  return (
    planned.length === row.sets &&
    planned.every(
      (s, i) =>
        s.number === i + 1 &&
        weight(s) === weight(first) &&
        (!sided(s.unit) || s.right !== undefined),
    )
  );
}
function score(exposure: Exposure) {
  return exposure.sets.filter((s) => !s.extra).reduce((n, s) => n + amount(s), 0);
}
function exact(set: LoggedSet) {
  return set.rir !== undefined && set.rir !== "Unsure" && set.rir !== "5+";
}

// Compare consecutive visits only. A different effort or a gap in the
// prescription breaks the run. Extra work stays in volume and records.
function consistent(a: Exposure, b: Exposure) {
  if (
    a.session.day === b.session.day ||
    !full(a) ||
    !full(b) ||
    a.row.sets !== b.row.sets ||
    a.row.rir.join() !== b.row.rir.join()
  )
    return false;
  const prior = ordered(b);
  return ordered(a)
    .filter((s) => !s.extra)
    .every((s, i) => {
      const previous = prior[i];
      return previous && exact(s) && s.rir === previous.rir && weight(s) === weight(previous);
    });
}
type Pattern = { kind: "decline" | "minimum" | "plateau" | "dip"; text: string };
function pattern(exposures: Exposure[], minimum: number): Pattern | undefined {
  const latest = exposures[0];
  if (!latest || !full(latest)) return;
  const run = [latest];
  for (const past of exposures.slice(1)) {
    const last = run.at(-1);
    if (!last || !consistent(last, past)) break;
    run.push(past);
  }
  const [, previous, third] = run;
  if (!previous) return;
  const recent = score(latest);
  const unit = latest.sets[0]?.unit.startsWith("seconds") ? "seconds" : "reps";
  const dates = (first: Exposure) => `${first.session.day} to ${latest.session.day}`;
  if (third && recent < score(previous) && score(previous) < score(third)) {
    return {
      kind: "decline",
      text: `Two consecutive declines · ${dates(third)}. Total ${unit} fell from ${score(third)} to ${score(previous)} to ${recent} at the same load and reported RIR. Review recovery and technique.`,
    };
  }
  const missed = latest.sets.some(
    (s) =>
      !s.extra &&
      amount(s) < minimum &&
      previous.sets.some((p) => p.number === s.number && amount(p) < minimum),
  );
  if (missed)
    return {
      kind: "minimum",
      text: `Below the minimum on the same set twice · ${dates(previous)}. Review effort and load before progressing.`,
    };
  let oldest = latest;
  let count = 1;
  for (const past of run.slice(1)) {
    if (score(past) !== recent) break;
    oldest = past;
    count++;
  }
  if (
    count >= 3 &&
    Date.parse(latest.session.day) - Date.parse(oldest.session.day) >= 28 * 86400000
  ) {
    return {
      kind: "plateau",
      text: `Possible plateau · ${count} matching workouts from ${dates(oldest)}. Total ${unit}, load and RIR held steady for at least four weeks. Review recovery and technique first.`,
    };
  }
  if (recent < score(previous))
    return {
      kind: "dip",
      text: `Lower total than ${previous.session.day}. Check the next comparable workout before drawing a conclusion.`,
    };
}

function guidance(
  latest: Exposure,
  exercise: Exercise | undefined,
  target: Series["target"],
  increment: number | undefined,
) {
  const [min, max] = target;
  const sets = ordered(latest).filter((s) => !s.extra);
  const first = sets[0];
  if (!first || !full(latest))
    return "Keep the previous baseline. The planned sets are incomplete or use different loads, movements or setups.";
  if (!exercise || exercise.method === "Manual")
    return "Manual progression. Review the logged results before choosing a change.";
  if (sets.some((s) => !s.rir || s.rir === "Unsure"))
    return "Effort is unknown for at least one planned set. Keep the previous baseline.";
  if (sets.some((s) => s.rir !== "5+" && Number(s.rir) < latest.row.rir[0]))
    return "Repeat the load. At least one set was harder than the target RIR.";
  const timed = first.unit.startsWith("seconds");
  const unit = timed ? "seconds" : "reps";
  if (sets.some((s) => amount(s) < min))
    return `Below the ${min}-${timed ? "second" : "rep"} minimum. Review the load and technique before increasing difficulty.`;
  if (sets.some((s) => amount(s) < max))
    return `Hold the load. Build toward ${max} ${unit}${sided(first.unit) ? " on both sides" : ""} on each set at the target effort.`;
  if (timed || exercise.primary === "Core" || exercise.method === "Time then difficulty")
    return "All planned sets reached the top of the range. Review control before increasing difficulty.";
  const assisted = savedLoad(first) === "assisted";
  if (!assisted && exercise.method === "Reps then less assistance")
    return "All planned sets reached the top of the range. Check the assistance setting before choosing a change.";
  const load = weight(first);
  const reason = "All planned sets reached the top of the range with enough reps in reserve.";
  if (!increment || !load)
    return `${reason} Check the smallest available ${assisted ? "reduction in assistance" : "increase"} before changing the load.`;
  const next = Number((load + (assisted ? -increment : increment)).toFixed(6));
  if (next <= 0 || next === load)
    return `${reason} Review available settings before changing assistance or load.`;
  const label = assisted ? "kg assistance" : savedLoad(first) === "per hand" ? "kg per hand" : "kg";
  const percent = (increment / load) * 100;
  if (percent > 5)
    return `${reason} The next setting of ${next} ${label} is a large ${percent.toFixed(1)}% ${assisted ? "drop in assistance" : "jump"}. Review a smaller step or repeat the load.`;
  return `${reason} Consider ${next} ${label} and aim for at least ${min} ${unit} per set.`;
}

// Total reps require a complete prescription at the same load and reported effort.
// Never add the two sides of unilateral work together.
function repComparison(latest: Exposure, prior: Exposure | undefined, exposures: Exposure[]) {
  const first = latest.sets[0];
  if (first?.unit !== "reps" || !prior || !consistent(latest, prior)) return;
  const before = score(prior);
  const after = score(latest);
  const best = (visit: Exposure) =>
    visit.sets.reduce(
      (max, s) => (!s.extra && weight(s) === weight(first) ? Math.max(max, s.amount) : max),
      0,
    );
  const previousBest = exposures.slice(1).reduce((max, v) => Math.max(max, best(v)), 0);
  const delta = after - before;
  return `${before} → ${after} reps (${delta > 0 ? "+" : ""}${delta})${best(latest) === previousBest ? " · Tied best set" : ""}`;
}

function describe({ key, exposures, target }: Series, report: ProgressInput, library?: Library) {
  const latest = exposures[0];
  if (!latest) return;
  const first = ordered(latest)[0];
  if (!first) return;
  const profile = report.profiles.get(first.exerciseId);
  const name =
    latest.row.choices.find((c) => c.exerciseId === first.exerciseId)?.name ??
    profile?.name ??
    first.exerciseId;
  const increment = library?.preferences[first.exerciseId]?.setups?.find(
    (m) => m.id === first.machine?.id,
  )?.increment;
  const prior = exposures.slice(1).find((e) => e.sets.some((s) => s.number === first.number));
  const previous = prior?.sets.find((s) => s.number === first.number);
  const records = personalRecords(
    exposures.flatMap((e) => e.sets.map((set) => ({ set, day: e.session.day }))),
  );
  return {
    key,
    name,
    first,
    latest,
    target,
    prior,
    previous,
    records,
    exposures,
    comparison: repComparison(latest, prior, exposures),
    guidance: guidance(latest, profile, target, increment),
    pattern: pattern(exposures, target[0]),
  };
}

export function progression(report: ProgressInput, library?: Library) {
  const selected = new Set(report.sessions.map((s) => s.id));
  const series = new Map<string, Series>();
  // Start each series at its newest selected session. Older history supplies
  // context even for a single rotation. Never look ahead into later workouts.
  for (const { session, key, set, target } of workingHistory(report.saved)) {
    let group = series.get(key);
    if (!group && !selected.has(session.id)) continue;
    const row = session.snapshot.rows.find((r) => r.id === set.rowId);
    if (!row) continue;
    if (!group) {
      group = { key, target, exposures: [] };
      series.set(key, group);
    }
    let visit = group.exposures.at(-1);
    if (visit?.session.id !== session.id) {
      visit = { session, row, sets: [] };
      group.exposures.push(visit);
    }
    visit.sets.push(set);
  }
  return Array.from(series.values(), (group) => describe(group, report, library))
    .filter((item) => item !== undefined)
    .sort(
      (a, b) => newestFirst(a.latest.session, b.latest.session) || a.name.localeCompare(b.name),
    );
}

export type Trend = ReturnType<typeof progression>[number];

// Only this preview treats the current draft as performed. Never include it in saved reports.
export function workoutProgress(
  session: SessionData,
  history: readonly SessionData[],
  library?: Library,
) {
  const preview: SessionData =
    session.status === "draft" ? { ...session, status: "partial" } : session;
  const past = history.filter(
    (s) =>
      s.id !== session.id &&
      (session.status === "draft" ? s.day <= session.day : newestFirst(s, session) > 0),
  );
  return progression(
    {
      sessions: [preview],
      saved: [preview, ...past],
      profiles: new Map(catalogue(library).map((e) => [e.id, e])),
    },
    library,
  );
}
