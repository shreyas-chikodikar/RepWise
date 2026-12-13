import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, test } from "vitest";
import { projectHome } from "../application/home";
import { createBackup } from "../application/storage";
import { RepWiseDatabase } from "./database";
import { Repository, StaleData } from "./repository";

let db: RepWiseDatabase;
let store: Repository;
const first = { day: "2024-02-29", kg: 71.05, note: "  morning " };
const second = { day: "2024-03-02", kg: 72 };
async function version() {
  return (await store.readMeasurements()).state;
}

beforeEach(async () => {
  db = new RepWiseDatabase(crypto.randomUUID());
  store = new Repository(db);
});
afterEach(async () => {
  await db.delete();
});

test("clean starts, corrected chronology, Home, notes and export preserve draft ownership and rotation", async () => {
  expect((await store.readMeasurements()).weights).toEqual([]);
  await store.choose("Lower A", await version());
  const draft = await store.claimDraft(await version(), first.day, "UTC", {
    slot: "Lower A",
    revision: 1,
    changes: {},
  });
  await store.saveMeasurement(await version(), first);
  await store.saveMeasurement(await version(), second);
  const { weights, state } = await store.readMeasurements();
  expect(weights[0]).toMatchObject({ note: "morning", revision: 1 });
  const moved = { day: "2024-03-03", kg: 70.15, note: "  " };
  await store.saveMeasurement(state, moved, weights[0]);
  const snapshot = await store.readHome();
  expect(snapshot.active).toEqual(draft);
  expect(snapshot.state.next).toBe("Lower A");
  expect(snapshot.completedDays).toEqual([]);
  expect(projectHome(snapshot).weights).toEqual([second, { day: moved.day, kg: moved.kg }]);
  const backup = await createBackup(store);
  expect(backup.records.measurements).toEqual(snapshot.weights);
  expect(backup.records.measurements[1]).toMatchObject({ day: moved.day, revision: 2 });
  expect(backup.records.measurements[1]).not.toHaveProperty("note");
});

test("duplicate submissions, occupied dates, invalid values and stale versions cannot overwrite a reading", async () => {
  const state = await version();
  const race = await Promise.allSettled([
    store.saveMeasurement(state, first),
    store.saveMeasurement(state, first),
  ]);
  expect(race.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  await store.saveMeasurement(await version(), second);
  const before = await store.readMeasurements();
  const current = before.state;
  const original = before.weights[0];
  if (!original) throw new Error("Missing weigh-in");
  await expect(store.saveMeasurement(current, first)).rejects.toBeInstanceOf(StaleData);
  await expect(store.saveMeasurement(current, second, original)).rejects.toBeInstanceOf(StaleData);
  await expect(
    store.saveMeasurement(current, first, { ...original, revision: 0 }),
  ).rejects.toBeInstanceOf(StaleData);
  await expect(
    store.saveMeasurement({ ...current, generation: "other" }, first, original),
  ).rejects.toBeInstanceOf(StaleData);
  for (const entry of [
    { ...first, kg: 0 },
    { ...first, kg: NaN },
    { ...first, kg: Infinity },
    { ...first, day: "2024-02-30" },
    { ...first, day: "9999-12-31" },
  ])
    await expect(store.saveMeasurement(current, entry, original)).rejects.toThrow(
      "Invalid weigh-in",
    );
  expect(await store.readMeasurements()).toEqual(before);
});

test("failed date move rolls back both dates and control, then retries against the original version", async () => {
  await store.saveMeasurement(await version(), first);
  const before = await store.readMeasurements();
  let fail = true;
  db.control.hook("updating", () => {
    if (fail) throw new DOMException("Full", "QuotaExceededError");
  });
  const move = () => store.saveMeasurement(before.state, second, before.weights[0]);
  await expect(move()).rejects.toMatchObject({ name: "QuotaExceededError" });
  expect(await store.readMeasurements()).toEqual(before);
  fail = false;
  await move();
  expect((await store.readMeasurements()).weights).toMatchObject([{ ...second, revision: 2 }]);
});
