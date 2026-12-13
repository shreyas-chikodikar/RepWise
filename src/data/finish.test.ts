import { trainingReport } from "../domain/training";
import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, test } from "vitest";
import { projectHome } from "../application/home";
import { createBackup } from "../application/storage";
import { sided, type Action, type Edit, type LoggedSet } from "../domain/log";
import { emptyName } from "../domain/plan";
import { compareWorkout, finishPlan } from "../domain/review";
import { RepWiseDatabase, type Session } from "./database";
import { Repository, StaleData } from "./repository";

let db: RepWiseDatabase;
let store: Repository;
const day = "2026-12-13";
beforeEach(async () => {
  db = new RepWiseDatabase(crypto.randomUUID());
  store = new Repository(db);
  await store.choose("Upper B", (await store.readHome()).state);
  await store.claimDraft((await store.readHome()).state, day, "Europe/Berlin");
});
afterEach(async () => {
  await db.delete();
});

async function draft() {
  const { state, active } = await store.readTraining();
  if (!active) throw new Error("Missing draft");
  return { version: state, session: active };
}
async function write(action: Action | Edit) {
  const { version, session } = await draft();
  return store.writeLog(version, session, action);
}
async function complete(count = 1) {
  await write("skip");
  for (let i = 0; i < count; i++) {
    await write({
      type: "entry",
      value: { weight: "20", amount: "10", rir: "2", ...(i >= 18 && { right: "12" }) },
    });
    await write("complete");
  }
  return draft();
}

test("saving Upper B in two tabs finishes once and a late retry cannot close the next draft", async () => {
  const { version, session } = await complete(20);
  const other = new RepWiseDatabase(db.name);
  try {
    const [a, b] = await Promise.all([
      store.finish(version, session),
      new Repository(other).finish(version, session),
    ]);
    expect(a).toEqual(b);
    expect(a).toMatchObject({
      id: session.id,
      status: "complete",
      currentRowId: null,
      nextAfterSave: "Lower B",
    });
    const home = await store.readHome();
    expect(home.state).toMatchObject({
      revision: version.revision + 1,
      next: "Lower B",
      openSessionId: null,
    });
    expect(home.active).toBeUndefined();
    expect(home.completedDays).toEqual([day]);
    expect(projectHome(home).latest).toMatchObject({
      name: "Upper B",
      completed: 20,
      partial: false,
    });
    expect(await store.readReview(session.id)).toBe("saved");
    const next = await store.claimDraft(home.state, day, "UTC");
    expect(next.snapshot.slot).toBe("Lower B");
    const before = await store.snapshot();
    expect(await store.finish(version, session)).toEqual(a);
    expect(await store.snapshot()).toEqual(before);
    await expect(store.finish({ ...version, generation: "stale" }, session)).rejects.toBeInstanceOf(
      StaleData,
    );
  } finally {
    other.close();
  }
});

test("review saves only the draft and final save strips unfinished values while preserving actual work", async () => {
  await complete();
  await write({ type: "entry", value: { weight: "17,", amount: "" } });
  await write({ type: "omit", rowId: "ub-chest" });
  const { session, version } = await write({
    type: "review",
    value: { note: "  Test note  ", override: "Lower A" },
  });
  db.close();
  const review = await store.readReview(session.id);
  expect(review).toMatchObject({ session, version, history: [] });
  expect((await store.readHome()).completedDays).toEqual([]);
  expect(finishPlan(session, version.next)).toMatchObject({
    status: "partial",
    selected: "Lower A",
    remaining: 17,
    unfinished: true,
    model: { skipped: 2 },
  });
  const saved = await store.finish(version, session);
  expect(saved.status).toBe("partial");
  expect(saved.note).toBe("Test note");
  expect(saved.log?.sets).toEqual(session.log?.sets);
  expect(saved.log?.unfinished).toEqual({});
  expect(saved.log?.review).toBeUndefined();
  expect((await store.readHome()).state.next).toBe("Lower A");
  expect((await createBackup(store)).records.sessions).toEqual([saved]);
});

test("a failed final commit preserves all draft data and can retry with the same revision", async () => {
  await complete();
  const { version, session } = await write({ type: "review", value: { note: "Keep this" } });
  const before = await store.snapshot();
  let fail = true;
  db.control.hook("updating", () => {
    if (fail) throw new DOMException("No space", "QuotaExceededError");
  });
  await expect(store.finish(version, session)).rejects.toMatchObject({
    name: "QuotaExceededError",
  });
  expect(await store.snapshot()).toEqual(before);
  fail = false;
  await store.finish(version, session);
  const home = await store.readHome();
  expect(home.completedDays).toEqual([day]);
  expect(home.state.next).toBe("Upper B");
  expect(home.latest).toMatchObject({ note: "Keep this", status: "partial" });
});

test("no empty or warm-up only save, stale review or discarded draft can affect attendance", async () => {
  const first = await draft();
  await expect(store.finish(first.version, first.session)).rejects.toThrow("working set");
  await write("skip");
  await write({ type: "warmup", rowId: "ub-chest" });
  await write({ type: "entry", value: { weight: "10", amount: "10" } });
  const warm = await write("complete");
  await expect(store.finish(warm.version, warm.session)).rejects.toThrow("working set");
  await write({ type: "entry", value: { weight: "20", amount: "10", rir: "0" } });
  const old = await write("complete");
  const current = await write("undo");
  await expect(store.finish(old.version, old.session)).rejects.toBeInstanceOf(StaleData);
  await store.discard(current.version, current.session);
  await expect(store.finish(current.version, current.session)).rejects.toBeInstanceOf(StaleData);
  expect((await store.readHome()).completedDays).toEqual([]);
});

test("custom and repeated sessions preserve the selection, and Lower B wraps to Upper A", async () => {
  const { session, version } = await draft();
  const full = { ...session, completedWorkingSets: 20 };
  expect(finishPlan(full, "Lower A", full).selected).toBe("Lower A");
  const lower = (await store.readTraining()).templates.find((t) => t.slot === "Lower B");
  if (!lower) throw new Error("No Lower B");
  expect(
    finishPlan({ ...session, snapshot: lower, completedWorkingSets: 18 }, "Lower B").selected,
  ).toBe("Upper A");
  await store.discard(version, session);
  const custom = await store.claimDraft((await store.readHome()).state, day, "UTC", {
    slot: emptyName,
  });
  await store.addExercise((await store.readHome()).state, custom, "incline-db-press");
  const logged = await complete(3);
  const result = await store.finish(logged.version, logged.session);
  expect(result.status).toBe("complete");
  expect(result.nextAfterSave).toBe("Upper B");
});

test("records require a comparable baseline and exclude warm-ups, other targets and load conventions", async () => {
  const { session: draftSession, version } = await complete();
  const session = await store.finish(version, draftSession);
  const log = session.log;
  const first = log?.sets[0];
  if (!log || !first) throw new Error("Missing set");
  const variant = (values: Partial<LoggedSet>): Session => ({
    ...session,
    log: { ...log, sets: [{ ...first, ...values }] },
  });
  const heavier = { ...variant({ kg: 25 }), id: "later", day: "2026-12-14" };
  const prior = { ...session, id: "prior", day: "2026-12-12" };
  expect(compareWorkout(heavier, []).records).toEqual([]);
  expect(compareWorkout(heavier, [session]).records.map((record) => record.label)).toEqual([
    "Heaviest load",
    "Best load for 10 reps",
  ]);
  expect(compareWorkout(variant({ amount: 12 }), [prior]).records).toMatchObject([
    { before: 10, after: 12 },
  ]);
  expect(compareWorkout(variant({ amount: 8 }), [prior]).records).toEqual([]);
  const changed: Session = {
    ...session,
    snapshot: {
      ...session.snapshot,
      rows: session.snapshot.rows.map((row) => ({
        ...row,
        choices: row.choices.map((c) => ({ ...c, target: [5, 8] as const })),
      })),
    },
  };
  const result = compareWorkout(heavier, [
    changed,
    variant({ warmup: true }),
    variant({ load: "total" }),
    variant({ exerciseId: "machine-chest-press" }),
  ]);
  expect(result.records).toEqual([]);
  expect(result.comparisons.size).toBe(0);
  const assisted = (kg: number) => ({
    ...variant({ load: "assisted", assistanceKg: kg, kg: 0 }),
    id: String(kg),
    day: kg === 15 ? "2026-12-12" : day,
  });
  expect(compareWorkout(assisted(10), [assisted(15)]).records).toMatchObject([
    { before: 15, after: 10, unit: "kg" },
  ]);
  expect(compareWorkout(assisted(20), [assisted(15)]).records).toEqual([]);
});

test("a complete rotation survives restore with all 71 sets, attendance and next slot intact", async () => {
  const days = [day, "2026-12-15", "2026-12-17", "2026-12-19"];
  const slots = ["Upper B", "Lower B", "Upper A", "Lower A"];
  for (const [i, date] of days.entries()) {
    const active = await store.claimDraft((await store.readHome()).state, date, "Europe/Berlin");
    expect(active.snapshot.slot).toBe(slots[i]);
    await write("skip");
    for (const row of active.snapshot.rows) {
      const exercise = row.choices[0];
      if (!exercise) throw new Error("Missing exercise");
      const amount = String(exercise.target[0]);
      for (let set = 0; set < row.sets; set++) {
        await write({
          type: "entry",
          value: { weight: "10", amount, rir: "2", ...(sided(exercise.unit) && { right: amount }) },
        });
        await write("complete");
      }
    }
    const { session, version } = await draft();
    expect((await store.finish(version, session)).status).toBe("complete");
  }
  const file = await createBackup(store);
  const copy = new RepWiseDatabase(crypto.randomUUID());
  try {
    const restored = new Repository(copy);
    await restored.restore((await restored.readHome()).state, JSON.stringify(file));
    const home = await restored.readHome();
    expect(home.state.next).toBe("Upper B");
    expect(home.completedDays.sort()).toEqual(days);
    expect(projectHome(home).latest).toMatchObject({ name: "Lower A", partial: false });
    const { records } = await restored.snapshot();
    expect(records.sessions).toEqual(file.records.sessions);
    const report = trainingReport(
      records.sessions,
      home.state.library,
      new Date(2026, 11, 19, 12),
      { rotation: 0 },
    );
    expect(report.sessions).toHaveLength(4);
    expect(report.sets).toBe(71);
    expect(report.effort.average).toBe(2);
    expect(report.volume.reduce((n, v) => n + v.direct, 0)).toBe(71);
  } finally {
    await copy.delete();
  }
});
