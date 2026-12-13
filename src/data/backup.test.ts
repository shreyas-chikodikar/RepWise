import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, test } from "vitest";
import { analysisCsv } from "../application/analysisCsv";
import { createBackup } from "../application/storage";
import type { Action, Edit } from "../domain/log";
import { reminderDue } from "../domain/preferences";
import { baseline } from "../domain/programme";
import { InvalidBackup, parseBackup } from "./backup";
import { RepWiseDatabase } from "./database";
import { Repository, StaleData } from "./repository";

let db: RepWiseDatabase;
let repo: Repository;
const day = "2024-02-29";
const machine = { id: "station", name: '=Stack, "A"' };
const entry = { machine, weight: "12.5", amount: "7", rir: "5+" } as const;
beforeEach(() => {
  db = new RepWiseDatabase(crypto.randomUUID());
  repo = new Repository(db);
});
afterEach(async () => {
  await db.delete();
});
async function version() {
  return (await repo.readSettings()).state;
}

async function populate() {
  await repo.choose("Upper A", await version());
  await repo.savePreferences(await version(), {
    weeklyGoal: 4,
    skipCheckIn: true,
    focusByDefault: true,
    reminderDays: 30,
  });
  await repo.saveLibrary(await version(), {
    type: "create",
    exercise: {
      id: "custom-hold",
      name: "My hold",
      primary: "Core",
      secondary: [],
      unit: "seconds",
      equipment: "Other",
      method: "Manual",
      setup: "Floor",
    },
  });
  await repo.saveLibrary(await version(), {
    type: "setup",
    id: "machine-chest-press",
    setup: { ...machine, notes: "Seat 2", increment: 2.5 },
  });
  await repo.saveMeasurement(await version(), {
    day,
    kg: 71,
    note: ' @formula, "note"\nsecond line',
  });
  let draft = await repo.claimDraft(await version(), day, "UTC");
  expect(draft.log).toMatchObject({ phase: "skipped", layout: { focus: true } });
  const steps: (Edit | Action)[] = [
    { type: "warmup", rowId: "ua-chest" },
    { type: "entry", value: entry },
    "complete",
    { type: "entry", value: entry },
    "complete",
    { type: "swap", rowId: "ua-chest", exerciseId: "flat-db-press" },
    { type: "entry", value: { weight: "9", amount: "8", rir: "Unsure" } },
    "complete",
    { type: "review", value: { note: "Small, test" } },
  ];
  for (const step of steps) draft = (await repo.writeLog(await version(), draft, step)).session;
  const saved = await repo.finish(await version(), draft);
  await repo.revise("Upper A", saved.snapshot.rows.slice(1), day, await version());
  return saved;
}

test("full backup round trip preserves snapshots, settings, machine, mixed sets and unfinished repeat, rotating generation", async () => {
  const saved = await populate();
  const repeated = await repo.repeat(await version(), saved, day, "UTC");
  const { session } = await repo.writeLog(await version(), repeated, {
    type: "entry",
    value: { ...entry, weight: "17," },
  });
  const backup = await createBackup(repo);
  const source = JSON.stringify(backup);
  expect((await parseBackup(source)).records).toEqual(JSON.parse(source).records);
  const original = await version();
  await expect(repo.restore(original, source)).rejects.toBeInstanceOf(StaleData);
  await expect(repo.reset(original)).rejects.toBeInstanceOf(StaleData);
  await repo.discard(original, session);
  await repo.reset(await version());
  const fresh = await version();
  expect(fresh).toMatchObject({ next: null, revision: 0, weeklyGoal: 3 });
  expect((await repo.readHome()).templates).toEqual(baseline);
  await repo.restore(fresh, source);
  db.close();
  const restored = await repo.readHome();
  expect(restored.state.generation).not.toBe(original.generation);
  expect(restored.state.generation).not.toBe(fresh.generation);
  expect(restored.active?.log?.unfinished["0"]?.weight).toBe("17,");
  expect((await repo.snapshot()).records).toEqual({
    ...backup.records,
    control: [{ ...original, generation: restored.state.generation }],
  });
  await expect(repo.writeLog(original, session, "complete")).rejects.toBeInstanceOf(StaleData);
});

test("rejects corrupt, unsupported, malformed, duplicate and orphaned data without changing local state", async () => {
  await populate();
  const backup = await createBackup(repo);
  const state = await version();
  const original = await repo.snapshot();
  const reject = async (source: string) => {
    await expect(repo.restore(state, source)).rejects.toBeInstanceOf(InvalidBackup);
    expect(await repo.snapshot()).toEqual(original);
  };
  await reject("{");
  await reject("date,weight");
  await reject(JSON.stringify({ ...backup, exportedAt: new Date(0).toISOString() }));
  const unsigned = JSON.stringify({ ...backup, checksum: undefined });
  expect((await parseBackup(unsigned)).records.sessions).toHaveLength(1);
  for (const [find, replace] of [
    ['"formatVersion":1', '"formatVersion":99'],
    ['"schemaVersion":3', '"schemaVersion":99'],
    ['"measurements":1', '"measurements":2'],
    ['"revision":2', '"revision":1'],
    ['"weeklyGoal":4', '"weeklyGoal":0'],
    ['"openSessionId":null', '"openSessionId":"missing"'],
    ['"day":"2024-02-29"', '"day":"2024-02-30"'],
    ['"kg":71', '"kg":-5'],
    ['"amount":7', '"amount":"invalid"'],
    ['"rir":"5+"', '"rir":"9"'],
    ['"machine":{"id":"station"', '"machine":{"id":"unknown"'],
    ['"load":"total"', '"load":"assisted"'],
    ['"rowId":"ua-chest"', '"rowId":"unknown"'],
    ['"secondary":[]', '"secondary":false'],
    ['"preferences":{', '"preferences":{"__proto__":{},'],
    ['"increment":2.5', '"increment":0'],
    ['"status":"partial"', '"status":"complete"'],
  ] as const) {
    expect(unsigned).toContain(find);
    await reject(unsigned.replace(find, replace));
  }
  await reject(
    JSON.stringify({
      ...backup,
      checksum: undefined,
      counts: { ...backup.counts, measurements: 2 },
      records: {
        ...backup.records,
        measurements: [...backup.records.measurements, ...backup.records.measurements],
      },
    }),
  );
});

test("stale previews, stale reset and an interrupted transaction leave all four tables intact", async () => {
  const source = JSON.stringify(await createBackup(repo));
  const old = await version();
  await populate();
  const state = await version();
  const original = await repo.snapshot();
  await expect(repo.restore(old, source)).rejects.toBeInstanceOf(StaleData);
  await expect(repo.reset(old)).rejects.toBeInstanceOf(StaleData);
  db.control.hook("updating", () => {
    throw new DOMException("No space", "QuotaExceededError");
  });
  await expect(repo.restore(state, source)).rejects.toMatchObject({ name: "QuotaExceededError" });
  await expect(repo.reset(state)).rejects.toMatchObject({ name: "QuotaExceededError" });
  expect(await repo.snapshot()).toEqual(original);
});

test("CSV separates sets and readings, escapes text and omits draft sets", async () => {
  const saved = await populate();
  const draft = await repo.repeat(await version(), saved, day, "UTC");
  const edit = await repo.writeLog(await version(), draft, { type: "entry", value: entry });
  await repo.writeLog(edit.version, edit.session, "complete");
  const { records } = await repo.snapshot();
  const sets = analysisCsv(records, "sets");
  expect(sets.split("\r\n")).toHaveLength(4);
  expect(sets).toContain('"warm-up"');
  expect(sets).toContain('"per hand"');
  expect(sets).toContain('"Unsure"');
  expect(sets).toContain(`"'=Stack, ""A"""`);
  expect(sets).not.toContain(draft.id);
  expect(analysisCsv(records, "weight")).toContain(`"'@formula, ""note""\nsecond line"`);
});

test("reminder dates are explicit, calendar based, configurable and stale-safe", async () => {
  const state = await version();
  expect(reminderDue(state, new Date())).toBe(true);
  await repo.confirmBackup(state, day);
  const updated = await version();
  expect(reminderDue(updated, new Date(2024, 2, 6))).toBe(false);
  expect(reminderDue(updated, new Date(2024, 2, 7))).toBe(true);
  expect(reminderDue({ ...updated, reminderDays: 0 }, new Date())).toBe(false);
  await expect(repo.confirmBackup(state, day)).rejects.toBeInstanceOf(StaleData);
  await expect(repo.savePreferences(updated, { weeklyGoal: 0 })).rejects.toThrow();
  expect(await version()).toEqual(updated);
});

test("schema 2 legacy draft upgrades before preview without creating new sets", async () => {
  await repo.choose("Upper A", await version());
  await repo.claimDraft(await version(), day, "UTC");
  const backup = await createBackup(repo);
  const source = JSON.stringify({
    ...backup,
    schemaVersion: 2,
    checksum: undefined,
    records: {
      ...backup.records,
      sessions: backup.records.sessions.map((s) => ({
        ...s,
        changes: undefined,
        source: undefined,
        completedWorkingSets: 1,
      })),
    },
  });
  const file = await parseBackup(source);
  expect(file.records.sessions[0]).toMatchObject({
    source: "template",
    changes: {},
    completedWorkingSets: 1,
  });
  expect(file.records.sessions[0]?.log).toBeUndefined();
});
