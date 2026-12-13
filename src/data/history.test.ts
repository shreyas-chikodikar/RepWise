import { progression, workoutProgress } from "../domain/progression";
import { trainingReport } from "../domain/training";
import { reviewExport } from "../domain/reviewExport";
import "fake-indexeddb/auto";
import { afterEach, beforeEach, test, expect } from "vitest";
import { projectHome } from "../application/home";
import { createBackup } from "../application/storage";
import { type Action, type Edit, initialLog, updateLog } from "../domain/log";
import { emptyName } from "../domain/plan";
import { compareWorkout, finishPlan, workingHistory } from "../domain/review";
import { workout } from "../domain/workout";
import { RepWiseDatabase } from "./database";
import { Repository, StaleData } from "./repository";

let db: RepWiseDatabase;
let store: Repository;
const day = "2026-12-13";
const entry = { weight: "20", amount: "10", rir: "2" } as const;
const match = {
  slot: "Upper B",
  exerciseId: "incline-db-press",
  target: [8, 12],
  rir: [2, 2],
  unit: "reps",
  load: "per hand",
} as const;
async function version() {
  return (await store.readHistory()).state;
}
beforeEach(async () => {
  db = new RepWiseDatabase(crypto.randomUUID());
  store = new Repository(db);
  await store.choose("Lower A", await version());
});
afterEach(async () => {
  await db.delete();
});

async function save(operations: (Action | Edit)[] = [], custom = false) {
  let session = await store.claimDraft(
    await version(),
    day,
    "UTC",
    custom ? { slot: emptyName } : { slot: "Upper B", revision: 1, changes: {} },
  );
  if (custom) {
    await store.addExercise(await version(), session, "incline-db-press");
    const { active } = await store.readTraining();
    if (!active) throw new Error("No custom draft");
    session = active;
  }
  const actions: (Action | Edit)[] = [
    "skip",
    { type: "entry", value: entry },
    "complete",
    ...operations,
    { type: "review", value: { note: "Test only" } },
  ];
  for (const action of actions)
    session = (await store.writeLog(await version(), session, action)).session;
  return store.finish(await version(), session);
}

test("an old correction updates later comparisons, Home and export without rewriting chronology", async () => {
  const first = await save();
  const latest = await save();
  const state = await version();
  const corrected = await store.correct(state, first, {
    index: 0,
    entry: { ...entry, amount: "8", rir: "Unsure" },
  });
  const history = (await store.readHistory()).history;
  expect(corrected).toMatchObject({
    day,
    finishedAt: first.finishedAt,
    status: "partial",
    revision: first.revision + 1,
  });
  expect(corrected.log?.sets[0]).toEqual({ ...first.log?.sets[0], amount: 8, rir: "Unsure" });
  expect(compareWorkout(corrected, history).comparisons.size).toBe(0);
  expect(compareWorkout(latest, history).records).toMatchObject([{ before: 8, after: 10 }]);
  expect(await store.previousSet({ ...match, rir: [1, 2] }, 1, day)).toBeUndefined();
  expect(await store.previousSet(match, 1, day)).toEqual(latest.log?.sets[0]);
  expect(projectHome(await store.readHome())).toMatchObject({
    latest: { id: latest.id },
    progress: { previousReps: 8, latestReps: 10 },
    completedDays: [day, day],
    session: { slot: "Lower A" },
  });
  expect((await createBackup(store)).records.sessions).toContainEqual(corrected);
  const future = { ...latest, id: "future", day: "2026-12-15" };
  await db.sessions.add(future);
  expect(await store.previousSet(match, 1, "2026-12-12")).toBeUndefined();
  expect(
    [...workingHistory([future, latest, corrected, { ...first, status: "draft" }], latest)].map(
      (x) => x.session.id,
    ),
  ).toEqual([first.id]);
  expect(compareWorkout({ ...latest, status: "draft" }, [future]).comparisons.size).toBe(0);
});

test("a repeated partial plan preserves working variants, order and extras but starts fresh", async () => {
  const rowId = "ub-chest";
  const original = await save([
    { type: "extra", rowId },
    { type: "swap", rowId, exerciseId: "machine-chest-press" },
    { type: "entry", value: { ...entry, weight: "45" } },
    "complete",
    { type: "omit", rowId },
    { type: "move", rowId: "ub-pull", delta: -1 },
  ]);
  if (original.snapshot.slot === emptyName) throw new Error("Expected template");
  await store.revise(
    original.snapshot.slot,
    original.snapshot.rows.map((r) => ({ ...r, sets: 1 })),
    day,
    await version(),
  );
  const state = await version();
  const repeat = () => store.repeat(state, original, "2026-12-14", "Europe/Berlin");
  const claims = await Promise.allSettled([repeat(), repeat()]);
  expect(claims.filter((c) => c.status === "fulfilled")).toHaveLength(1);
  db.close();
  const home = await store.readHome();
  expect(home.completedDays).toEqual([day]);
  expect(home.state.next).toBe("Lower A");
  const draft = home.active;
  if (!draft?.log) throw new Error("No draft");
  expect(draft).toMatchObject({
    repeatedFrom: original.id,
    currentRowId: "ub-pull",
    day: "2026-12-14",
    completedWorkingSets: 0,
    snapshot: original.snapshot,
    log: { ...initialLog },
  });
  expect(draft.note).toBeUndefined();
  expect(draft.finishedAt).toBeUndefined();
  expect(await db.sessions.get(original.id)).toEqual(original);
  const plan = finishPlan(draft, "Lower A");
  expect(plan.model).toMatchObject({ total: 21, skipped: 0 });
  expect(plan.model.rows[1]?.exercise.exerciseId).toBe("incline-db-press");
  const full = { ...draft, completedWorkingSets: 21 };
  expect(finishPlan(full, "Lower A").selected).toBe("Lower A");
  expect(finishPlan(full, "Upper B").selected).toBe("Lower B");
  expect(
    finishPlan(
      { ...full, log: { ...draft.log, review: { note: "", override: "Upper A" } } },
      "Lower A",
    ).selected,
  ).toBe("Upper A");
  let log = draft.log;
  for (const op of [
    "skip",
    { type: "jump", rowId },
    { type: "entry", value: entry },
    "complete",
  ] as const)
    log = updateLog(draft.snapshot, 0, log, op, day).log;
  expect(workout(draft.snapshot, log, 1).current?.exercise.exerciseId).toBe("machine-chest-press");
  const before = await store.snapshot();
  await expect(store.repeat(home.state, original, day, "UTC")).rejects.toBeInstanceOf(StaleData);
  expect(await store.snapshot()).toEqual(before);
});

test("custom repeat and correction roll back on control write failure, reject stale revisions and protect the open draft", async () => {
  const original = await save([], true);
  const state = await version();
  const before = await store.snapshot();
  let fail = true;
  db.control.hook("updating", () => {
    if (fail) throw new DOMException("Full", "QuotaExceededError");
  });
  await expect(store.correct(state, original, { note: "new" })).rejects.toMatchObject({
    name: "QuotaExceededError",
  });
  await expect(store.repeat(state, original, day, "UTC")).rejects.toMatchObject({
    name: "QuotaExceededError",
  });
  fail = false;
  await expect(
    store.correct(state, original, { index: 0, entry: { ...entry, amount: "0" } }),
  ).rejects.toThrow("Invalid set");
  await expect(
    store.correct({ ...state, generation: "other" }, original, { note: "x" }),
  ).rejects.toBeInstanceOf(StaleData);
  await expect(
    store.repeat({ ...state, generation: "other" }, original, day, "UTC"),
  ).rejects.toBeInstanceOf(StaleData);
  expect(await store.snapshot()).toEqual(before);
  const repeat = await store.repeat(state, original, day, "UTC");
  expect(repeat).toMatchObject({
    source: "empty",
    snapshot: original.snapshot,
    completedWorkingSets: 0,
  });
  const next = await version();
  await expect(store.correct(next, repeat, { note: "x" })).rejects.toBeInstanceOf(StaleData);
  const correct = () => store.correct(next, original, { note: "updated" });
  const results = await Promise.allSettled([correct(), correct()]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  await expect(store.correct(await version(), original, { note: "stale" })).rejects.toBeInstanceOf(
    StaleData,
  );
  expect((await store.readHome()).active).toEqual(repeat);
  expect((await store.readHome()).completedDays).toEqual([day]);
});

test("warm-up and assisted hold edits retain units, sides, set identity and optional RIR", async () => {
  const rowId = "ub-core";
  const value = { ...entry, right: "30", assisted: true, assistance: "7.5" };
  const saved = await save([
    { type: "jump", rowId },
    { type: "warmup", rowId },
    { type: "entry", value },
    "complete",
    { type: "entry", value },
    "complete",
  ]);
  const warm = await store.correct(await version(), saved, {
    index: 1,
    entry: { ...value, rir: undefined },
  });
  const result = await store.correct(await version(), warm, {
    index: 2,
    entry: { ...value, amount: "22", right: "21", assistance: "5", rir: "5+" },
  });
  expect(result.log?.sets[1]).toEqual({ ...saved.log?.sets[1], rir: undefined });
  expect(result.log?.sets[2]).toEqual({
    ...saved.log?.sets[2],
    amount: 22,
    right: 21,
    assistanceKg: 5,
    rir: "5+",
  });
  expect([...workingHistory([result])]).toHaveLength(2);
  expect(result.completedWorkingSets).toBe(2);
});

test("T04–05 · correcting 33 to 32 reps updates the same guidance and tied best across all reports", async () => {
  async function press(date: string, amounts: number[]) {
    let draft = await store.claimDraft(await version(), date, "UTC", {
      slot: "Upper B",
      revision: 1,
      changes: {},
    });
    for (const action of [
      "skip",
      ...amounts.flatMap((amount): (Action | Edit)[] => [
        { type: "entry", value: { ...entry, amount: String(amount) } },
        "complete",
      ]),
    ] as const)
      draft = (await store.writeLog(await version(), draft, action)).session;
    return store.finish(await version(), draft);
  }
  const first = await press("2026-12-09", [11, 10, 9]);
  const latest = await press(day, [12, 11, 10]);
  expect(workoutProgress(latest, [first])[0]?.comparison).toBe("30 → 33 reps (+3)");
  const corrected = await store.correct(await version(), latest, {
    index: 0,
    entry: { ...entry, amount: "11" },
  });
  await store.revise("Upper B", [...latest.snapshot.rows].reverse(), day, await version());
  const home = await store.readHome();
  expect(home.history).toContainEqual(first);
  expect(home.history).toContainEqual(corrected);
  const report = trainingReport(home.history, undefined, new Date(2026, 11, 13, 12), { weeks: 1 });
  const dashboard = progression(report)[0];
  const summary = workoutProgress(corrected, home.history)[0];
  const exported = reviewExport(home, {
    ...home.state,
    exportId: "test",
    createdAt: home.state.changedAt,
    kind: "Two-week lean bulk",
    startDate: "2026-11-30",
    endDate: day,
    exerciseId: null,
    profile: "",
    adherence: "Consistent",
  }).data.training;
  expect(exported.effort).toEqual(report.effort);
  expect(dashboard?.guidance).toContain("Hold the load");
  for (const trend of [summary, dashboard, exported.progression[0]]) {
    expect(trend?.comparison).toBe("30 → 32 reps (+2) · Tied best set");
    expect(trend?.guidance).toBe(dashboard?.guidance);
  }
  const reverted = await store.correct(await version(), corrected, {
    index: 0,
    entry: { ...entry, amount: "12" },
  });
  expect(workoutProgress(reverted, [first])[0]?.comparison).toBe("30 → 33 reps (+3)");
});

test("T02 · split press variants and two machine identities remain distinct within one row", async () => {
  const id = "machine-chest-press";
  const machines = [
    { id: "north", name: "North" },
    { id: "south", name: "South" },
  ];
  for (const machine of machines)
    await store.saveLibrary(await version(), {
      type: "setup",
      id,
      setup: { ...machine, notes: "" },
    });
  const result = await save([
    { type: "swap", rowId: "ub-chest", exerciseId: id },
    ...machines.flatMap((machine): (Action | Edit)[] => [
      { type: "entry", value: { ...entry, weight: "40", machine } },
      "complete",
    ]),
  ]);
  const series = workoutProgress(result, []);
  expect(series).toHaveLength(3);
  expect(series.map((t) => t.first.machine?.id)).toEqual(
    expect.arrayContaining([undefined, "north", "south"]),
  );
  expect(series.every((t) => t.guidance.includes("incomplete"))).toBe(true);
});
