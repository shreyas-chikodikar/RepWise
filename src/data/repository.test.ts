import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, beforeEach, expect, test } from "vitest";
import { loadHome, projectHome } from "../application/home";
import { createBackup, storageHelp } from "../application/storage";
import { baseline, slots, summarise } from "../domain/programme";
import { RepWiseDatabase, rotationSchema } from "./database";
import { Repository, StaleData } from "./repository";

let db: RepWiseDatabase;
let store: Repository;
const day = "2026-12-12";
const zone = "Europe/Berlin";

beforeEach(() => {
  db = new RepWiseDatabase(crypto.randomUUID());
  store = new Repository(db);
});
afterEach(async () => {
  await db.delete();
});

test("the readiness probe commits without changing selection, revisions or draft ownership", async () => {
  await store.choose("Lower B", (await store.readHome()).state);
  expect(await store.checkStorage()).toEqual({ draft: false });
  await store.claimDraft((await store.readHome()).state, day, zone);
  const before = await store.snapshot();
  expect(await store.checkStorage()).toEqual({ draft: true });
  expect(await store.snapshot()).toEqual(before);
  db.control.hook("updating", () => {
    throw new DOMException("Test", "QuotaExceededError");
  });
  await expect(store.checkStorage()).rejects.toMatchObject({ name: "QuotaExceededError" });
  expect(await store.snapshot()).toEqual(before);
});

test("JSON includes every table, older revisions, active draft and measurements", async () => {
  await store.choose("Upper A", (await store.readHome()).state);
  const draft = await store.claimDraft((await store.readHome()).state, day, zone);
  await store.revise("Upper A", draft.snapshot.rows.slice(1), day, (await store.readHome()).state);
  await db.measurements.add({ day, kg: 70, revision: 1, changedAt: draft.changedAt });
  const file = JSON.parse(JSON.stringify(await createBackup(store)));
  expect(file.schemaVersion).toBe(db.verno);
  expect(file.formatVersion).toBe(1);
  expect(file.counts).toEqual({ control: 1, sessions: 1, templates: 5, measurements: 1 });
  expect(Object.keys(file.records).sort()).toEqual(db.tables.map((t) => t.name).sort());
  expect(file.records).toEqual((await store.snapshot()).records);
  expect(file.records.control[0].openSessionId).toBe(draft.id);
  expect(file.exportId).not.toBe((await createBackup(store)).exportId);
});

test("storage messages distinguish full, unavailable and incompatible storage", () => {
  expect(storageHelp(new DOMException("", "QuotaExceededError"))).toContain("full");
  expect(storageHelp(new DOMException("", "SecurityError"))).toContain("Allow");
  expect(storageHelp(new DOMException("", "VersionError"))).toContain("compatible");
});

test("a clean store contains only programme data and one empty rotation", async () => {
  const data = await store.readHome();
  expect(data.state).toMatchObject({ next: null, openSessionId: null, revision: 0, weeklyGoal: 3 });
  expect(data.templates).toEqual(baseline);
  expect(data.templates.map((t) => t.slot)).toEqual(slots);
  expect(data.templates.map((t) => summarise(t).sets)).toEqual([18, 15, 20, 18]);
  const rows = data.templates.flatMap((t) => t.rows);
  expect(new Set(rows.map((r) => r.id)).size).toBe(30);
  expect(rows.filter((r) => r.id.endsWith("-core")).reduce((n, r) => n + r.sets, 0)).toBe(8);
  expect(rows.filter((r) => !r.optional).reduce((n, r) => n + r.sets, 0)).toBe(69);
  expect(rows.find((r) => r.id === "ua-core")?.choices[1]).toMatchObject({
    unit: "seconds",
    target: [20, 40],
  });
  expect(rows.find((r) => r.id === "ub-core")?.choices[0]?.unit).toBe("seconds-per-side");
  expect(rows.find((r) => r.id === "lb-split")?.choices).toHaveLength(3);
  expect(data.weights).toEqual([]);
  expect(await db.sessions.count()).toBe(0);
  expect(projectHome(data).session.state).toBe("first");
});

test("selection survives reopening without reseeding, starting or writing history", async () => {
  const { state } = await store.readHome();
  await store.choose("Lower B", state);
  db.close();
  await db.open();
  const data = await store.readHome();
  expect(data.state).toMatchObject({ generation: state.generation, revision: 1, next: "Lower B" });
  expect(data.completedDays).toEqual([]);
  expect(data.active).toBeUndefined();
  expect(await db.templates.count()).toBe(4);
  expect(await db.sessions.count()).toBe(0);
  await store.choose("Lower B", data.state);
  expect((await store.readHome()).state.revision).toBe(1);
});

test("a stale choice cannot overwrite another selection or another dataset", async () => {
  const { state } = await store.readHome();
  await store.choose("Lower A", state);
  await expect(store.choose("Upper A", state)).rejects.toBeInstanceOf(StaleData);
  await expect(store.choose("Upper A", { generation: "old", revision: 1 })).rejects.toBeInstanceOf(
    StaleData,
  );
  expect((await store.readHome()).state.next).toBe("Lower A");
});

test("two tabs converge on one owner and the open plan keeps its original revision", async () => {
  await store.choose("Upper B", (await store.readHome()).state);
  const { state } = await store.readHome();
  const second = new RepWiseDatabase(db.name);
  try {
    const [a, b] = await Promise.all([
      store.claimDraft(state, day, zone),
      new Repository(second).claimDraft(state, day, zone),
    ]);
    expect(a.id).toBe(b.id);
    expect(await db.sessions.count()).toBe(1);
    const data = await store.readHome();
    expect(data.state.openSessionId).toBe(a.id);
    expect(data.completedDays).toHaveLength(0);
    await expect(store.choose("Lower A", data.state)).rejects.toBeInstanceOf(StaleData);
    const old = a.snapshot;
    const updated = await store.revise("Upper B", old.rows.slice(1), day, data.state);
    expect(updated.revision).toBe(2);
    expect(await db.templates.get(["Upper B", 1])).toEqual(old);
    expect((await store.readHome()).active?.snapshot).toEqual(old);
    expect((await loadHome(store))?.model.workouts["Upper B"].sets).toBe(20);
    expect((await loadHome(store))?.model.session).toMatchObject({
      state: "active",
      exercise: "Incline DB press",
    });
    expect(summarise(updated).sets).toBe(17);
  } finally {
    second.close();
  }
});

test("an invalid or conflicting revision leaves the original intact", async () => {
  const { state } = await store.readHome();
  await expect(store.revise("Upper A", [], day, state)).rejects.toThrow();
  expect(await db.templates.count()).toBe(4);
  const rows = baseline[0]?.rows.slice(1) ?? [];
  await store.revise("Upper A", rows, day, state);
  await expect(store.revise("Upper A", rows, day, state)).rejects.toBeInstanceOf(StaleData);
  expect((await loadHome(store))?.model.workouts["Upper A"].sets).toBe(15);
  expect(await db.templates.count()).toBe(5);
});

test("a failure after writing a session rolls back both records", async () => {
  await store.choose("Upper A", (await store.readHome()).state);
  const { state } = await store.readHome();
  db.control.hook("updating", () => {
    throw new Error("write interrupted");
  });
  await expect(store.claimDraft(state, day, zone)).rejects.toThrow("write interrupted");
  expect(await db.sessions.count()).toBe(0);
  expect((await store.readHome()).state).toEqual(state);
});

test("broken ownership fails closed instead of inventing a new workout", async () => {
  const { state } = await store.readHome();
  await db.control.update("local", { openSessionId: "missing" });
  expect(await loadHome(store)).toBeNull();
  await expect(store.choose("Upper A", state)).rejects.toThrow("draft ownership");
  expect((await db.control.get("local"))?.openSessionId).toBe("missing");
});

test("Home reads dated measurements and counts each saved session with work", async () => {
  await store.choose("Lower A", (await store.readHome()).state);
  const draft = await store.claimDraft((await store.readHome()).state, day, zone);
  await db.sessions.bulkAdd([
    { ...draft, id: "full", status: "complete", completedWorkingSets: 15 },
    { ...draft, id: "partial", status: "partial", completedWorkingSets: 1 },
    { ...draft, id: "none", status: "partial", completedWorkingSets: 0 },
  ]);
  await db.measurements.bulkAdd(
    ["2026-12-10", "2026-12-09"].map((day, i) => ({
      day,
      kg: 72 - i,
      revision: 1,
      changedAt: draft.changedAt,
    })),
  );
  const home = await loadHome(store);
  expect(home?.model.completedDays).toEqual([day, day]);
  expect(home?.model.weights.map((w) => w.kg)).toEqual([71, 72]);
});

async function seedV1(valid: boolean) {
  const old = new Dexie(db.name);
  old.version(1).stores(rotationSchema);
  await old.table("templates").bulkAdd([...baseline]);
  if (valid)
    await old.table("control").add({
      id: "local",
      next: "Upper B",
      revision: 5,
      weeklyGoal: 3,
      changedAt: new Date().toISOString(),
    });
  old.close();
}
test("an upgrade keeps the previous rotation and template IDs", async () => {
  await seedV1(true);
  const data = await store.readHome();
  expect(db.verno).toBe(3);
  expect(data.state).toMatchObject({ next: "Upper B", revision: 5, openSessionId: null });
  expect(data.state.generation).toBeTruthy();
  expect(data.templates).toEqual(baseline);
});

test("failed migration does not replace the old database", async () => {
  await seedV1(false);
  await expect(db.open()).rejects.toThrow("Missing rotation");
  const old = new Dexie(db.name);
  try {
    await old.open();
    expect(old.verno).toBe(1);
    expect(await old.table("templates").count()).toBe(4);
    expect(await old.table("control").count()).toBe(0);
  } finally {
    old.close();
  }
});

test("an incomplete programme aborts the upgrade without seeding over it", async () => {
  await seedV1(true);
  const old = new Dexie(db.name);
  await old.open();
  await old.table("templates").delete(["Upper B", 1]);
  old.close();
  await expect(db.open()).rejects.toThrow("Missing baseline");
  await old.open();
  try {
    expect(old.verno).toBe(1);
    expect(await old.table("templates").count()).toBe(3);
    expect((await old.table("control").get("local")).next).toBe("Upper B");
  } finally {
    old.close();
  }
});

test("a version 2 draft migrates without changing the next slot or snapshot", async () => {
  const old = new Dexie(db.name);
  old.version(2).stores({
    ...rotationSchema,
    sessions: "id,status,day,[snapshot.slot+day]",
    measurements: "day",
  });
  const snapshot = baseline[0];
  if (!snapshot) throw new Error("Missing baseline");
  const legacy = {
    id: "legacy",
    day,
    zone,
    status: "draft",
    snapshot,
    currentRowId: "ua-chest",
    completedWorkingSets: 2,
    revision: 3,
    changedAt: new Date().toISOString(),
  };
  await old.table("templates").bulkAdd([...baseline]);
  await old.table("control").add({
    id: "local",
    next: "Lower B",
    generation: "original",
    openSessionId: "legacy",
    revision: 5,
    weeklyGoal: 3,
    changedAt: legacy.changedAt,
  });
  await old.table("sessions").add(legacy);
  old.close();
  const data = await store.readTraining();
  expect(data.active).toEqual({ ...legacy, source: "template", changes: {} });
  expect(data.state).toMatchObject({
    generation: "original",
    revision: 5,
    next: "Lower B",
    openSessionId: "legacy",
  });
});

test("a swap saves the correct unit for today and leaves the baseline intact", async () => {
  const { state } = await store.readTraining();
  const draft = await store.claimDraft(state, day, zone, {
    slot: "Upper A",
    revision: 1,
    changes: { "ua-core": "long-plank" },
  });
  expect(draft.snapshot.rows.at(-1)?.choices[0]).toMatchObject({
    unit: "seconds",
    target: [20, 40],
  });
  expect((await store.readTraining()).templates[0]?.rows.at(-1)?.choices[0]?.unit).toBe("reps");
  expect((await store.readHome()).state.next).toBeNull();
  await store.discard((await store.readTraining()).state, draft);
  expect((await store.readTraining()).active).toBeUndefined();
  expect(await db.sessions.count()).toBe(0);
});

test("unknown swaps, stale previews and omitted required work cannot create a draft", async () => {
  const { state } = await store.readTraining();
  const invalid: Record<string, string | null>[] = [
    { "ua-chest": null },
    { "ua-core": "missing" },
    { "bad-row": "ab-wheel" },
  ];
  for (const changes of invalid) {
    await expect(
      store.claimDraft(state, day, zone, { slot: "Upper A", revision: 1, changes }),
    ).rejects.toThrow();
  }
  await expect(
    store.claimDraft(state, day, zone, { slot: "Upper A", revision: 2, changes: {} }),
  ).rejects.toBeInstanceOf(StaleData);
  expect((await store.readTraining()).state).toEqual(state);
  expect(await db.sessions.count()).toBe(0);
});

test("a stale discard cannot remove additions or a replacement draft", async () => {
  const { state } = await store.readTraining();
  const draft = await store.claimDraft(state, day, zone, { slot: "Empty workout" });
  const initial = await store.readTraining();
  await store.addExercise(initial.state, draft, "leg-press");
  const changed = await store.readTraining();
  await expect(store.discard(initial.state, draft)).rejects.toBeInstanceOf(StaleData);
  await expect(store.discard(changed.state, draft)).rejects.toBeInstanceOf(StaleData);
  if (!changed.active) throw new Error("Missing draft");
  expect(changed.active.snapshot.rows[0]?.id).toEqual(changed.active.currentRowId);
  await store.discard(changed.state, changed.active);
  const other = await store.claimDraft((await store.readTraining()).state, day, zone, {
    slot: "Empty workout",
  });
  await expect(store.discard((await store.readTraining()).state, draft)).rejects.toBeInstanceOf(
    StaleData,
  );
  expect((await store.readTraining()).active?.id).toBe(other.id);
});

test("a failed discard restores both the pointer and session", async () => {
  const { state } = await store.readTraining();
  const draft = await store.claimDraft(state, day, zone, { slot: "Empty workout" });
  const before = await store.readTraining();
  db.control.hook("updating", () => {
    throw new Error("write interrupted");
  });
  await expect(store.discard(before.state, draft)).rejects.toThrow("write interrupted");
  expect(await store.readTraining()).toEqual(before);
});

test("T02 · each prescribed row and alternative matches the PRD ranges, units and effort", () => {
  // Per row: working sets, target, minimum RIR (all have a maximum of 2).
  const expected = [
    "3x5-8@2 3x6-8@2 2x8-12@2 2x6-10@2 2x12-20@1 2x10-15@1 2x10-15@1 2x6-12@1",
    "3x6-10@2 3x6-10@2 2x8-12@1 2x10-15@1 3x8-12@1 2x10-15@1",
    "3x8-12@2 3x8-12@2 2x8-12@1 2x10-15@1 2x12-20@1 2x12-20@1 2x10-15@1 2x10-15@1 2x20-45@1",
    "3x6-10@2 3x8-12@2 2x12-15@1 3x8-12@1 2x12-20@1 3x10-15@1 2x8-15@1",
  ];
  for (const [index, plan] of baseline.entries()) {
    const prescriptions = expected[index]?.split(" ");
    expect(plan.rows).toHaveLength(prescriptions?.length ?? 0);
    for (const [i, row] of plan.rows.entries()) {
      expect(row.rir[1]).toBe(2);
      for (const c of row.choices) {
        const plank = c.exerciseId === "long-plank";
        expect(`${row.sets}x${c.target.join("-")}@${row.rir[0]}`).toBe(
          plank ? "2x20-40@1" : prescriptions?.[i],
        );
        expect(c.unit).toBe(
          plank
            ? "seconds"
            : row.id === "ub-core"
              ? "seconds-per-side"
              : row.id.endsWith("-split")
                ? "reps-per-leg"
                : "reps",
        );
      }
    }
  }
});
