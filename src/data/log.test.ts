import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, test } from "vitest";
import { projectHome } from "../application/home";
import { createBackup } from "../application/storage";
import { type Action, type Edit, validateEntry } from "../domain/log";
import { RepWiseDatabase } from "./database";
import { Repository, StaleData } from "./repository";

let db: RepWiseDatabase;
let store: Repository;
const day = "2026-12-13";
const entry = { type: "entry", value: { weight: "20,5", amount: "10", rir: "Unsure" } } as const;
beforeEach(async () => {
  db = new RepWiseDatabase(crypto.randomUUID());
  store = new Repository(db);
  await store.choose("Upper B", (await store.readHome()).state);
  await store.claimDraft((await store.readHome()).state, day, "Europe/Berlin");
});
afterEach(async () => {
  await db.delete();
});
async function write(operation: Action | Edit) {
  const { active, state } = await store.readTraining();
  if (!active) throw new Error("Missing draft");
  return store.writeLog(state, active, operation);
}

test("a Step 7 record can resume midway through check-in, or skip without saving answers", async () => {
  const before = await store.readTraining();
  expect(before.active?.log).toBeUndefined();
  const answers = {
    sleep: "Poor",
    energy: "High",
    soreness: "Mild",
    muscles: ["Chest", "Back"],
  } as const;
  await write({ type: "checkIn", value: answers });
  db.close();
  expect((await store.readTraining()).active?.log?.checkIn).toEqual(answers);
  const { session } = await write("skip");
  expect(session.log?.checkIn).toEqual({ muscles: [] });
  expect(session.id).toBe(before.active?.id);
  expect(session.snapshot).toEqual(before.active?.snapshot);
  expect(session.completedWorkingSets).toBe(0);
});

test("incomplete raw input survives export and reopening without becoming a saved set", async () => {
  await write("continue");
  const value = { weight: "20,", amount: "" };
  const { session } = await write({ type: "entry", value });
  await expect(write("complete")).rejects.toThrow("Invalid set");
  db.close();
  expect((await store.readTraining()).active).toEqual(session);
  expect((await createBackup(store)).records.sessions[0]?.log).toMatchObject({
    unfinished: { 0: value },
    sets: [],
  });
});

test("validation distinguishes partial input, decimals, zero load and whole reps", () => {
  expect(validateEntry({ weight: "", amount: "" }, "reps")).toHaveProperty("rir");
  for (const weight of ["-1", "20,", "1e2", "NaN", " "])
    expect(validateEntry({ ...entry.value, weight }, "reps")).toHaveProperty("weight");
  for (const amount of ["-4", "1.5", "0", "10e1", " "])
    expect(validateEntry({ ...entry.value, amount }, "reps")).toHaveProperty("amount");
  for (const weight of ["0", "17.5", "17,5"])
    expect(validateEntry({ ...entry.value, weight, rir: "0" }, "reps")).toEqual({});
});

test("two writers attempting the same set commit once and preserve the open session", async () => {
  await write("skip");
  const { session, version } = await write(entry);
  const other = new RepWiseDatabase(db.name);
  try {
    const results = await Promise.allSettled(
      [store, new Repository(other)].map((client) => client.writeLog(version, session, "complete")),
    );
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.find((result) => result.status === "rejected")?.reason).toBeInstanceOf(
      StaleData,
    );
    const home = await store.readHome();
    expect(home.active?.log?.sets).toMatchObject([
      { rowId: "ub-chest", number: 1, kg: 20.5, amount: 10, rir: "Unsure" },
    ]);
    expect(home.state).toMatchObject({ next: "Upper B", openSessionId: session.id });
    expect(home.completedDays).toEqual([]);
    expect(await db.sessions.count()).toBe(1);
  } finally {
    other.close();
  }
});

test("a failed commit rolls back all changes and the same revision can retry", async () => {
  await write("skip");
  const { session, version } = await write(entry);
  const before = await store.snapshot();
  let fail = true;
  db.control.hook("updating", () => {
    if (fail) throw new Error("interrupted");
  });
  await expect(store.writeLog(version, session, "complete")).rejects.toThrow("interrupted");
  expect(await store.snapshot()).toEqual(before);
  fail = false;
  const saved = await store.writeLog(version, session, "complete");
  await expect(store.writeLog(version, session, "complete")).rejects.toBeInstanceOf(StaleData);
  expect(saved.session.completedWorkingSets).toBe(1);
});

test("Undo across an exercise boundary preserves later unfinished input through correction", async () => {
  await write("skip");
  for (let i = 0; i < 3; i++) {
    await write(entry);
    await write("complete");
  }
  const value = { weight: "40", amount: "" };
  await write({ type: "entry", value });
  const { session } = await write("undo");
  expect(session.currentRowId).toBe("ub-chest");
  expect(session.log?.unfinished[2]).toEqual({ ...entry.value, weight: "20.5" });
  db.close();
  await write({ type: "entry", value: { ...entry.value, rir: "5+" } });
  const next = await write("complete");
  expect(next.session.currentRowId).toBe("ub-pull");
  expect(next.session.log?.sets).toHaveLength(3);
  expect(next.session.log?.unfinished[3]).toEqual(value);
  expect(next.session.log?.sets.at(-1)).toMatchObject({ number: 3, rir: "5+" });
});

test("previous performance matches set number, movement and unit, excluding current work", async () => {
  await write("skip");
  await write(entry);
  const { session } = await write("complete");
  const set = session.log?.sets[0];
  if (!session.log || !set) throw new Error("Missing set");
  const match = {
    exerciseId: "incline-db-press",
    unit: "reps",
    slot: "Upper B",
    target: [8, 12],
    rir: [2, 2],
    load: "per hand",
  } as const;
  const previous = () => store.previousSet(match, 1, day);
  expect(await previous()).toBeUndefined();
  const savedAt = "2026-12-12T10:00:00Z";
  await db.sessions.add({
    ...session,
    id: "past",
    status: "complete",
    log: {
      ...session.log,
      sets: [
        { ...set, savedAt },
        { ...set, number: 2 },
        { ...set, unit: "seconds" },
        { ...set, exerciseId: "other" },
      ],
    },
  });
  expect(await previous()).toEqual({ ...set, savedAt });
  expect(await store.previousSet({ ...match, slot: "Upper A" }, 1, day)).toBeUndefined();
  await db.sessions.add({
    ...session,
    id: "older",
    status: "partial",
    log: { ...session.log, sets: [{ ...set, savedAt: "2026-12-01T10:00:00Z" }] },
  });
  expect(await previous()).toEqual({ ...set, savedAt });
});

test("reaching the last set stays a resumable draft and never advances attendance or rotation", async () => {
  const { active, state } = await store.readTraining();
  if (!active) throw new Error("Missing draft");
  await store.revise("Upper B", active.snapshot.rows.slice(1), day, state);
  await write("skip");
  for (let i = 0; i < 20; i++) {
    await write(i >= 18 ? { ...entry, value: { ...entry.value, right: "12" } } : entry);
    await write("complete");
  }
  await expect(write("complete")).rejects.toThrow("No set");
  const home = await store.readHome();
  expect(home.active?.snapshot).toEqual(active.snapshot);
  expect(home.active?.log?.sets.at(-1)).toMatchObject({
    number: 2,
    unit: "seconds-per-side",
    rowId: "ub-core",
  });
  expect(home.active?.status).toBe("draft");
  expect(home.completedDays).toEqual([]);
  expect(home.state.next).toBe("Upper B");
  expect(projectHome(home).session).toMatchObject({
    state: "active",
    completed: 20,
    exercise: "All planned sets logged",
  });
  expect((await write("undo")).session.currentRowId).toBe("ub-core");
});

test("switching views, exercises and order never moves raw input to another exercise", async () => {
  await write("skip");
  await write(entry);
  await write({ type: "focus" });
  await write({ type: "move", rowId: "ub-pull", delta: -1 });
  const { session } = await write({ type: "jump", rowId: "ub-pull" });
  expect(session.currentRowId).toBe("ub-pull");
  await write({ type: "entry", value: { weight: "42,", amount: "" } });
  db.close();
  const { session: returned } = await write({ type: "jump", rowId: "ub-chest" });
  expect(returned.log?.layout).toMatchObject({ focus: true });
  expect(returned.log?.layout?.order?.slice(0, 2)).toEqual(["ub-pull", "ub-chest"]);
  expect(returned.log?.unfinished).toEqual({ 0: entry.value, 3: { weight: "42,", amount: "" } });
  expect((await write("complete")).session.log?.sets[0]).toMatchObject({
    exerciseId: "incline-db-press",
    kg: 20.5,
  });
});

test("a two-set swap keeps earlier results, persists across reopen and isolates corrections", async () => {
  await write("skip");
  for (let i = 0; i < 2; i++) {
    await write(entry);
    await write("complete");
  }
  const { session: before } = await write({ type: "entry", value: { weight: "17,", amount: "" } });
  await write({ type: "swap", rowId: "ub-chest", exerciseId: "machine-chest-press" });
  db.close();
  const home = await store.readHome();
  expect(projectHome(home).session).toMatchObject({
    completed: 2,
    exercise: "Machine chest press",
  });
  expect(home.active?.snapshot).toEqual(before.snapshot);
  expect(home.active?.log?.sets).toEqual(before.log?.sets);
  await expect(write("complete")).rejects.toThrow("Invalid set");
  await write({ type: "entry", value: { weight: "40", amount: "9", rir: "1" } });
  const { session } = await write("complete");
  expect(session.log?.sets).toMatchObject([
    { exerciseId: "incline-db-press", number: 1, load: "per hand" },
    { exerciseId: "incline-db-press", number: 2, load: "per hand" },
    { exerciseId: "machine-chest-press", number: 3, kg: 40, load: "total" },
  ]);
  expect(session.currentRowId).toBe("ub-pull");
  await write({ type: "correct", index: 0 });
  expect(projectHome(await store.readHome()).session).toMatchObject({
    exercise: "Incline DB press",
  });
  const corrected = await write("complete");
  expect(corrected.session.log?.sets).toHaveLength(3);
  expect(corrected.session.log?.sets.at(-1)).toMatchObject({
    number: 1,
    exerciseId: "incline-db-press",
  });
  expect(corrected.session.currentRowId).toBe("ub-pull");
  expect((await store.readTraining()).templates[2]?.rows[0]?.choices[0]?.exerciseId).toBe(
    "incline-db-press",
  );
});

test("warm-ups are separate, optional RIR stays missing, extra sets count and Undo restores them", async () => {
  await write("skip");
  await write(entry);
  const rowId = "ub-chest";
  await write({ type: "warmup", rowId });
  await write({ type: "entry", value: { weight: "5", amount: "12" } });
  const warm = await write("complete");
  expect(warm.session.completedWorkingSets).toBe(0);
  expect(warm.session.log?.sets[0]?.rir).toBeUndefined();
  expect(warm.session.log?.sets[0]?.warmup).toBe(true);
  expect(warm.session.log?.unfinished[0]).toEqual(entry.value);
  await write("undo");
  const again = await write("complete");
  expect(again.session.completedWorkingSets).toBe(0);
  await write("complete");
  for (let i = 0; i < 2; i++) {
    await write(entry);
    await write("complete");
  }
  await write({ type: "extra", rowId });
  expect(projectHome(await store.readHome()).workouts["Upper B"].sets).toBe(21);
  await write(entry);
  const extra = await write("complete");
  expect(extra.session.completedWorkingSets).toBe(4);
  expect(extra.session.log?.sets.at(-1)).toMatchObject({ number: 4, extra: true });
  await expect(write({ type: "removeExtra", rowId })).rejects.toThrow();
  expect((await write("undo")).session.completedWorkingSets).toBe(3);
  const cleared = await write({ type: "clearCorrection", rowId });
  expect(cleared.session.currentRowId).toBe("ub-pull");
  expect(projectHome(await store.readHome()).workouts["Upper B"].sets).toBe(20);
});

test("skipping is reversible even with every remaining exercise skipped", async () => {
  await write("skip");
  await write(entry);
  const { session } = await write("complete");
  await write(entry);
  for (const row of session.snapshot.rows) await write({ type: "omit", rowId: row.id });
  const home = await store.readHome();
  expect(projectHome(home).session).toMatchObject({
    completed: 1,
    exercise: "Remaining sets skipped",
  });
  expect(home.active?.currentRowId).toBeNull();
  expect(home.completedDays).toEqual([]);
  expect(home.state.next).toBe("Upper B");
  db.close();
  await write({ type: "restore", rowId: "ub-chest" });
  expect((await write("complete")).session.completedWorkingSets).toBe(2);
});

test("per-side holds require both sides, count once and preserve assistance separately", async () => {
  await write("skip");
  await write({ type: "jump", rowId: "ub-core" });
  const value = {
    weight: "75",
    assisted: true,
    assistance: "15,5",
    amount: "25",
    rir: "2",
  } as const;
  await write({ type: "entry", value });
  await expect(write("complete")).rejects.toThrow("Invalid set");
  await write({ type: "entry", value: { ...value, right: "20" } });
  const { session } = await write("complete");
  expect(session.completedWorkingSets).toBe(1);
  expect(session.log?.sets).toMatchObject([
    {
      unit: "seconds-per-side",
      amount: 25,
      right: 20,
      kg: 0,
      assistanceKg: 15.5,
      load: "assisted",
    },
  ]);
  await db.sessions.add({ ...session, id: "fixture", status: "partial" });
  const match = {
    exerciseId: "side-plank",
    unit: "seconds-per-side",
    slot: "Upper B",
    target: [20, 45],
    rir: [1, 2],
  } as const;
  expect(await store.previousSet({ ...match, load: "total" }, 1, day)).toBeUndefined();
  expect(await store.previousSet({ ...match, load: "assisted" }, 1, day)).toMatchObject({
    assistanceKg: 15.5,
  });
  expect((await write("undo")).session.log?.unfinished[18]).toMatchObject({
    assistance: "15.5",
    right: "20",
  });
});

test("invalid plan changes and stale commands leave the session unchanged", async () => {
  const { session, version } = await write("skip");
  const before = await store.snapshot();
  await expect(
    write({ type: "swap", exerciseId: "leg-press", rowId: "ub-chest" }),
  ).rejects.toThrow();
  await expect(write({ type: "jump", rowId: "missing" })).rejects.toThrow();
  expect(await store.snapshot()).toEqual(before);
  await write({ type: "extra", rowId: "ub-chest" });
  await expect(
    store.writeLog(version, session, { type: "extra", rowId: "ub-chest" }),
  ).rejects.toBeInstanceOf(StaleData);
  expect(projectHome(await store.readHome()).workouts["Upper B"].sets).toBe(21);
});

test("timed holds need seconds but allow no added load and no reported RIR", async () => {
  const hold = { weight: "", amount: "32" };
  expect(validateEntry(hold, "seconds")).toEqual({});
  expect(validateEntry({ ...hold, weight: "2,5" }, "seconds")).toEqual({});
  expect(validateEntry({ ...hold, weight: "-2" }, "seconds")).toHaveProperty("weight");
  expect(validateEntry({ ...hold, amount: "" }, "seconds")).toHaveProperty("amount");
  expect(validateEntry({ ...hold, assisted: true }, "seconds")).toHaveProperty("assistance");
  expect(validateEntry(hold, "seconds-per-side")).toHaveProperty("right");
  expect(validateEntry(hold, "reps")).toMatchObject({
    weight: expect.any(String),
    rir: expect.any(String),
  });
  await write("skip");
  await write({ type: "jump", rowId: "ub-core" });
  await write({ type: "entry", value: { ...hold, right: "30" } });
  const { session, version } = await write("complete");
  const saved = await store.finish(version, session);
  expect(saved.log?.sets[0]).toMatchObject({ kg: 0, amount: 32, right: 30 });
  expect(saved.log?.sets[0]?.rir).toBeUndefined();
  const corrected = await store.correct((await store.readHistory()).state, saved, {
    index: 0,
    entry: { ...hold, right: "28", weight: "2,5" },
  });
  expect(corrected.log?.sets[0]).toMatchObject({ kg: 2.5, right: 28 });
  const { parseBackup } = await import("./backup");
  const backup = await parseBackup(JSON.stringify(await createBackup(store)));
  expect(backup.records.sessions[0]?.log?.sets[0]?.rir).toBeUndefined();
});
