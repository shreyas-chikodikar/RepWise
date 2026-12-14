import { expect, test } from "vitest";
import { exercises } from "./catalogue";
import type { Library } from "./library";
import { type CheckIn, initialLog, type LoggedSet } from "./log";
import { emptyName } from "./plan";
import { baseline, type Slot } from "./programme";
import { progression } from "./progression";
import type { SessionData } from "./review";
import { trainingReport } from "./training";

const today = new Date(2026, 11, 13, 12);
const day = "2026-12-13";
const press = "machine-chest-press";
const machine = { id: "north", name: "North" };
const library: Library = {
  custom: [],
  preferences: { [press]: { setups: [{ ...machine, notes: "", increment: 2.5 }] } },
};

function session(date: string, slot: Slot = "Upper A", full = false): SessionData {
  const snapshot = baseline.find((t) => t.slot === slot);
  if (!snapshot) throw Error("Missing baseline");
  const sets: LoggedSet[] = [];
  for (const row of full ? snapshot.rows : snapshot.rows.slice(0, 1)) {
    const c = row.choices[0];
    if (!c) throw Error("Missing exercise");
    for (let i = 1; i <= row.sets; i++)
      sets.push({
        exerciseId: c.exerciseId,
        rowId: row.id,
        number: i,
        unit: c.unit,
        amount: c.target[1],
        kg: 50,
        rir: "2",
        savedAt: date,
        ...(c.exerciseId === press && { machine }),
        ...(c.unit.includes("per-") && { right: c.target[1] }),
      });
  }
  return {
    id: date + slot,
    day: date,
    changedAt: date,
    finishedAt: date,
    completedWorkingSets: sets.length,
    status: full ? "complete" : "partial",
    snapshot,
    log: { ...initialLog, phase: "skipped", sets },
  };
}
function change(s: SessionData, edit: (set: LoggedSet) => Partial<LoggedSet>): SessionData {
  if (!s.log) throw Error("Missing log");
  return { ...s, log: { ...s.log, sets: s.log.sets.map((set) => ({ ...set, ...edit(set) })) } };
}
const visit = (date: string, amount: number, extra: Partial<LoggedSet> = {}) =>
  change(session(date), () => ({ amount, ...extra }));
function analyze(history: SessionData[], lib: Library | undefined = library) {
  return progression(trainingReport(history, lib, today, { weeks: 4 }), lib);
}
test("calendar uses local Monday boundaries, counts sessions on shared days and leaves drafts and future entries out", () => {
  const s = session(day);
  const history = [
    s,
    session(day, "Upper B"),
    session("2026-12-07"),
    session("2026-12-06"),
    session("2026-12-14"),
    { ...s, status: "draft" as const },
  ];
  const one = trainingReport(history, undefined, today, { weeks: 1 });
  expect(one.sessions).toHaveLength(3);
  expect(one.weeks[0]).toMatchObject({ start: "2026-12-07", through: day });
  expect(one.sets).toBe(9);
  expect(one.weeks[0]?.volume.find((row) => row.muscle === "Chest")?.direct).toBe(9);
  expect(one.weeks[0]?.volume.find((row) => row.muscle === "Triceps")?.indirect).toBe(9);
  expect(one.partial).toBe(3);
  const monday = trainingReport(history, undefined, new Date(2026, 11, 14, 1), { weeks: 4 });
  expect(monday.weeks.map((w) => w.sessions.length)).toEqual([1, 3, 1, 0]);
  expect(monday.weeks[0]?.through).toBe("2026-12-14");
  expect(trainingReport([], undefined, today, { weeks: 1 }).effort.average).toBeNull();
});

test("recovery counts each answer separately and excludes skipped check-ins", () => {
  const answered = (date: string, answers: Partial<CheckIn>): SessionData => {
    const workout = session(date);
    if (!workout.log) throw Error("Missing log");
    return {
      ...workout,
      log: { ...workout.log, phase: "answered", checkIn: { muscles: [], ...answers } },
    };
  };
  const history = [
    answered("2026-12-08", { sleep: "Good", energy: "Okay", soreness: "None" }),
    answered("2026-12-09", { sleep: "Good", soreness: "Mild" }),
    answered("2026-12-11", { sleep: "Okay", energy: "Low" }),
    session(day),
  ];
  expect(trainingReport(history, library, today, { weeks: 1 }).checks).toEqual({
    sleep: { Good: 2, Okay: 1, Poor: 0 },
    energy: { High: 0, Okay: 1, Low: 1 },
    soreness: { None: 1, Mild: 1, High: 0 },
  });
});

test("rotations span calendar weeks and count only four ordered complete slots, starting anywhere", () => {
  const first = session("2026-11-12", "Upper B", true);
  const custom = {
    ...first,
    id: "custom",
    snapshot: { ...first.snapshot, slot: emptyName, revision: 0 },
  } as const;
  const history = [
    first,
    session("2026-11-14", "Upper B", true),
    custom,
    session("2026-11-16", "Lower B"),
    session("2026-11-17", "Lower B", true),
    session("2026-11-20", "Upper A", true),
    session("2026-12-02", "Lower A", true),
    session(day, "Upper B", true),
  ];
  const last = trainingReport(history, undefined, today, { rotation: 0 });
  expect(last.groups.map((g) => g.length)).toEqual([1, 4]);
  expect(last.sets).toBe(20);
  const prior = trainingReport(history, undefined, today, { rotation: 1 });
  expect(prior.sets).toBe(71);
  expect(prior.volume.find((v) => v.muscle === "Core")?.direct).toBe(8);
  expect(prior.volume.find((v) => v.muscle === "Chest")?.direct).toBe(8);
  expect(prior.volume.reduce((n, v) => n + v.direct, 0)).toBe(71);
  expect(progression(prior).every((t) => t.latest.session.day < day)).toBe(true);
  expect(trainingReport(history, undefined, today, { weeks: 8 }).sessions).toHaveLength(8);
});
test("actual movements, extras, custom profiles and unknown effort are counted without warm-ups or doubling sides", () => {
  const base = session(day);
  const set = base.log?.sets[0];
  const exercise = exercises[0];
  if (!set || !exercise) throw Error("Missing data");
  const custom = {
    ...exercise,
    id: "custom-id",
    primary: "Glutes" as const,
    secondary: ["Core" as const],
  };
  const sets: LoggedSet[] = [
    { ...set, warmup: true },
    { ...set, rir: "0" },
    { ...set, number: 2, rir: "4" },
    { ...set, number: 3, exerciseId: "db-row", rir: "5+" },
    { ...set, number: 4, extra: true, rir: "Unsure" },
    { ...set, number: 5, exerciseId: custom.id, unit: "reps-per-leg", right: 5, rir: undefined },
  ];
  const mixed = {
    ...base,
    completedWorkingSets: 6,
    log: {
      ...initialLog,
      phase: "answered" as const,
      sets,
      checkIn: { sleep: "Poor" as const, energy: "High" as const, muscles: [] },
    },
  };
  const data = trainingReport([mixed], { ...library, custom: [custom] }, today, { weeks: 1 });
  expect(data).toMatchObject({
    sets: 6,
    unmapped: 1,
    effort: { exact: 2, average: 2, bounded: 1, missing: 2, unsure: 1 },
    checks: {
      sleep: { Good: 0, Okay: 0, Poor: 1 },
      energy: { High: 1, Okay: 0, Low: 0 },
      soreness: { None: 0, Mild: 0, High: 0 },
    },
  });
  expect(data.volume).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ muscle: "Glutes", direct: 1 }),
      expect.objectContaining({ muscle: "Core", indirect: 1 }),
      expect.objectContaining({ muscle: "Chest", direct: 3 }),
      expect.objectContaining({ muscle: "Triceps", indirect: 3 }),
      expect.objectContaining({ muscle: "Back", direct: 1 }),
    ]),
  );
});
test("progression explains the prescription, effort and equipment step without combining mixed sets", () => {
  const s = session(day);
  const advice = (item: SessionData) => analyze([item])[0]?.guidance;
  expect(advice(s)).toContain("52.5 kg");
  expect(advice(visit(day, 8, { kg: 17.5 }))).toContain("14.3%");
  expect(advice(visit(day, 8, { load: "assisted", assistanceKg: 50, kg: 0 }))).toContain(
    "47.5 kg assistance",
  );
  expect(advice(visit(day, 8, { machine: undefined }))).not.toContain("kg");
  expect(advice(change(s, (t) => ({ amount: 9 - t.number })))).toContain("Hold the load");
  expect(advice(change(s, (t) => ({ rir: t.number === 1 ? "2" : "1" })))).toContain("harder");
  expect(
    advice(change(s, (t) => ({ rir: t.number === 1 ? "2" : t.number === 2 ? "1" : "0" }))),
  ).toContain("harder");
  expect(advice(visit(day, 8, { rir: "0" }))).toContain("harder");
  for (const rir of [undefined, "Unsure"] as const)
    expect(advice(visit(day, 8, { rir }))).toContain("unknown");
  expect(advice(change(s, (t) => ({ kg: t.number === 2 ? 45 : 50 })))).toContain("incomplete");
  const split = analyze([change(s, (t) => ({ machine: t.number === 1 ? undefined : machine }))]);
  expect(split).toHaveLength(2);
  expect(split.every((t) => t.guidance.includes("incomplete"))).toBe(true);
  const holds = analyze([session(day, "Upper B", true)]).find(
    (t) => t.first.exerciseId === "side-plank",
  );
  expect(holds?.guidance).toContain("control");
});
test("matched series respect previous set number, records and chronology even outside the selected period", () => {
  const history = [
    visit("2026-08-01", 7),
    visit("2026-10-01", 8, { machine: undefined }),
    visit("2026-12-15", 11),
    visit(day, 9),
  ];
  const trend = analyze(history)[0];
  expect(trend?.exposures).toHaveLength(2);
  expect(trend?.previous).toMatchObject({ amount: 7, number: 1 });
  expect(trend?.records.get("Best reps at 50 kg")?.value).toBe(9);
  const changed = analyze([...history.slice(0, 3), visit(day, 6)])[0];
  expect(changed?.records.get("Best reps at 50 kg")?.value).toBe(7);
  expect(changed?.pattern?.kind).toBe("dip");
});
test("repeated declines, two misses and sustained flat results require complete matching exposures", () => {
  const first = visit("2026-11-01", 8);
  const middle = visit("2026-11-20", 7);
  const last = visit(day, 6);
  const signal = (...sessions: SessionData[]) => analyze(sessions)[0]?.pattern?.kind;
  expect(signal(first, middle, last)).toBe("decline");
  expect(signal(middle, last)).toBe("dip");
  expect(signal(visit("2026-12-10", 4), visit(day, 4))).toBe("minimum");
  expect(signal(first, visit("2026-11-20", 8), visit(day, 8))).toBe("plateau");
  expect(signal(visit("2026-12-01", 8), visit("2026-12-05", 8), visit(day, 8))).toBeUndefined();
  for (const different of [
    { kg: 52 },
    { rir: "1" as const },
    { rir: "Unsure" as const },
    { rir: undefined },
    { rir: "5+" as const },
  ])
    expect(
      signal(
        first,
        change(middle, () => different),
        last,
      ),
    ).toBeUndefined();
  expect(
    signal(
      first,
      change(middle, (t) => ({ warmup: t.number === 1 })),
      last,
    ),
  ).toBeUndefined();
  expect(signal(first, visit("2026-11-20", 7, { machine: undefined }), last)).toBe("dip");
});
