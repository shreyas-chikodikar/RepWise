import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, test } from "vitest";
import { type Exercise, exercises, prescriptionFor } from "../domain/catalogue";
import {
  available,
  emptyLibrary,
  matches,
  parseIncrement,
  related,
  updateLibrary,
} from "../domain/library";
import { baseline } from "../domain/programme";
import { emptyName } from "../domain/plan";
import { compareWorkout } from "../domain/review";
import { RepWiseDatabase } from "./database";
import { Repository, StaleData } from "./repository";

test("catalogue has 116 distinct profiles, all programme choices and every prescribed substitution", () => {
  expect(exercises).toHaveLength(116);
  expect(new Set(exercises.map((e) => e.id)).size).toBe(116);
  expect(new Set(exercises.map((e) => e.name)).size).toBe(116);
  for (const item of exercises) {
    expect(item.setup.trim()).toBeTruthy();
    expect(item.secondary).not.toContain(item.primary);
    expect(prescriptionFor(item).choices[0]).toMatchObject({
      exerciseId: item.id,
      name: item.name,
      unit: item.unit,
    });
    if (item.equipment === "Barbell") {
      const { alternatives } = related(item, emptyLibrary);
      expect(available(item)).toBe(false);
      expect(alternatives.some((e) => e.family === item.family && available(e))).toBe(true);
    }
  }
  for (const row of baseline.flatMap((t) => t.rows)) {
    for (const c of row.choices) {
      const item = exercises.find((e) => e.id === c.exerciseId);
      if (!item) throw new Error(c.exerciseId);
      expect(available(item)).toBe(true);
      expect(item).toMatchObject({ name: c.name, unit: c.unit });
      const ids = related(item, emptyLibrary).alternatives.map((a) => a.id);
      for (const other of row.choices) if (other !== c) expect(ids).toContain(other.exerciseId);
    }
  }
  expect(exercises.filter((e) => matches(e, "Lat pullDOWN")).map((e) => e.id)).toEqual([
    "lat-pulldown",
  ]);
  expect(exercises.some((e) => matches(e, "cable"))).toBe(false);
  for (const query of ["incline DB press", "incline dumbbell press"]) {
    expect(exercises.filter((e) => matches(e, query)).map((e) => e.id)).toContain(
      "incline-db-press",
    );
  }
});
test("missing increments stay unknown, invalid values are rejected and decimal commas supported", () => {
  expect(parseIncrement(" ")).toBeUndefined();
  expect(parseIncrement("1,25")).toBe(1.25);
  for (const value of ["0", "0,0001", "-1", "NaN", "3e2", "1,2,3"])
    expect(parseIncrement(value)).toBeNull();
});

let db: RepWiseDatabase;
let store: Repository;
beforeEach(() => {
  db = new RepWiseDatabase(crypto.randomUUID());
  store = new Repository(db);
});
afterEach(async () => {
  await db.delete();
});

const custom: Exercise = {
  id: "custom-test",
  name: "Wall hold",
  unit: "seconds",
  primary: "Quads",
  secondary: ["Glutes"],
  method: "Time then difficulty",
  equipment: "Bodyweight",
  setup: "Use the wall",
};
test("custom entries persist, reject stale changes, and snapshot into empty workouts and backups", async () => {
  const { state } = await store.readHistory();
  const operation = { type: "create" as const, exercise: custom };
  const version = await store.saveLibrary(state, operation);
  await expect(store.saveLibrary(state, operation)).rejects.toBeInstanceOf(StaleData);
  await expect(
    store.saveLibrary(version, {
      type: "create",
      exercise: { ...custom, id: "custom-new", name: "  WALL  hold " },
    }),
  ).rejects.toThrow();
  await store.claimDraft(version, "2026-12-13", "UTC", { slot: emptyName });
  const { state: current, active } = await store.readTraining();
  if (!active) throw new Error("Missing draft");
  await store.addExercise(current, active, custom.id);
  db.close();
  const { records } = await store.snapshot();
  expect(records.control[0]?.library?.custom).toEqual([custom]);
  expect(records.sessions[0]?.snapshot.rows[0]?.choices[0]).toMatchObject({
    exerciseId: custom.id,
    name: custom.name,
    unit: "seconds",
  });
  expect(records.templates).toHaveLength(4);
});
const id = "machine-chest-press";
const first = { id: "a", name: "Stack A", notes: "Seat 4", increment: 2.5 };
const second = { id: "b", name: "Stack B", notes: "" };
test("setup identity survives renaming and duplicate labels cannot merge histories", () => {
  const one = updateLibrary(undefined, { type: "setup", id, setup: first });
  const two = updateLibrary(one, { type: "setup", id, setup: second });
  expect(() =>
    updateLibrary(two, { type: "setup", id, setup: { ...first, name: " stack b " } }),
  ).toThrow();
  const next = updateLibrary(two, { type: "setup", id, setup: { ...first, name: "Renamed" } });
  expect(next.preferences[id]?.setups?.map((s) => s.id)).toEqual(["b", "a"]);
  expect(next.preferences[id]?.preferred).toBe("a");
  expect(one.preferences[id]?.setups?.[0]?.name).toBe("Stack A");
});
test("previous performance, records, pending values and Undo stay with their machine", async () => {
  let version = (await store.readHistory()).state;
  for (const setup of [first, second])
    version = await store.saveLibrary(version, { type: "setup", id, setup });
  async function record(machine: { id: string; name: string }, weight: string) {
    const { state } = await store.readTraining();
    await store.claimDraft(state, "2026-12-13", "UTC", {
      slot: "Upper A",
      revision: 1,
      changes: {},
    });
    const current = await store.readTraining();
    if (!current.active) throw new Error("Expected draft");
    const start = await store.writeLog(current.state, current.active, "skip");
    const value = {
      machine: { id: machine.id, name: machine.name },
      weight,
      amount: "10",
      rir: "1" as const,
    };
    const next = await store.writeLog(start.version, start.session, { type: "entry", value });
    db.close();
    expect((await store.readTraining()).active?.log?.unfinished[0]).toEqual(value);
    const saved = await store.writeLog(next.version, next.session, "complete");
    const undo = await store.writeLog(saved.version, saved.session, "undo");
    expect(undo.session.log?.unfinished[0]).toEqual(value);
    const again = await store.writeLog(undo.version, undo.session, "complete");
    return store.finish(again.version, again.session);
  }
  const a = await record(first, "35");
  const b = await record(second, "50");
  expect(compareWorkout(b, [a]).comparisons.size).toBe(0);
  expect(compareWorkout(b, [a]).records).toEqual([]);
  const previous = (machine?: string) =>
    store.previousSet(
      {
        exerciseId: id,
        unit: "reps",
        load: "total",
        slot: "Upper A",
        target: [5, 8],
        rir: [2, 2],
        machineId: machine,
      },
      1,
      "2026-12-13",
    );
  expect(await previous()).toBeUndefined();
  expect((await previous("a"))?.kg).toBe(35);
  expect((await previous("b"))?.kg).toBe(50);
  const improved = await record(first, "37.5");
  const result = compareWorkout(improved, [a, b]);
  expect(result.comparisons.size).toBe(1);
  expect(result.records).toContainEqual(
    expect.objectContaining({ label: "Heaviest load", before: 35, after: 37.5 }),
  );
  expect((await store.readHistory()).history).toHaveLength(3);
});
