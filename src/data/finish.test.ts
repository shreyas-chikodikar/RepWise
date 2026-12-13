import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, test } from "vitest";
import { projectHome } from "../application/home";
import { createBackup } from "../application/storage";
import type { Action, Edit, LoggedSet } from "../domain/log";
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
  const { session } = await complete();
  const log = session.log;
  const first = log?.sets[0];
  if (!log || !first) throw new Error("Missing set");
  const variant = (values: Partial<LoggedSet>): Session => ({
    ...session,
    log: { ...log, sets: [{ ...first, ...values }] },
  });
  const heavier = variant({ kg: 25 });
  expect(compareWorkout(heavier, []).records).toEqual([]);
  expect(compareWorkout(heavier, [session]).records.map((record) => record.label)).toEqual([
    "Heaviest load",
    "Best load for 10 reps",
  ]);
  expect(compareWorkout(variant({ amount: 12 }), [session]).records).toMatchObject([
    { before: 10, after: 12 },
  ]);
  expect(compareWorkout(variant({ amount: 8 }), [session]).records).toEqual([]);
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
  const assisted = (kg: number) => variant({ load: "assisted", assistanceKg: kg, kg: 0 });
  expect(compareWorkout(assisted(10), [assisted(15)]).records).toMatchObject([
    { before: 15, after: 10, unit: "kg" },
  ]);
  expect(compareWorkout(assisted(20), [assisted(15)]).records).toEqual([]);
});
