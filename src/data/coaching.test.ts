import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createBackup } from "../application/storage";
import {
  baselineTargets,
  currentTargets,
  type Reply,
  type Request,
  parseReply,
  ReviewError,
  validCoaching,
} from "../domain/coaching";
import type { Action, Edit } from "../domain/log";
import { pendingValid, reviewExport } from "../domain/reviewExport";
import { parseBackup } from "./backup";
import { RepWiseDatabase } from "./database";
import { Repository, StaleData } from "./repository";

let db: RepWiseDatabase;
let store: Repository;
const request: Request = {
  kind: "Two-week lean bulk",
  startDate: "2024-02-20",
  endDate: "2024-03-04",
  adherence: "Consistent",
  profile: "Test context",
  exerciseId: null,
};
beforeEach(() => {
  db = new RepWiseDatabase(crypto.randomUUID());
  store = new Repository(db);
});
afterEach(async () => {
  await db.delete();
});
async function version() {
  return (await store.readSettings()).state;
}
async function prepare(input = request) {
  const state = await store.updateReview(await version(), { type: "prepare", request: input });
  const data = await store.readHome();
  const ticket = pendingValid(data);
  if (!ticket) throw new Error("Missing preview");
  const preview = reviewExport(data, ticket);
  const reply: Reply = {
    ...preview.data.dailyTargets,
    formatVersion: 1,
    exportId: ticket.exportId,
    startDate: ticket.startDate,
    endDate: ticket.endDate,
    calories: { min: 2400, max: 2500 },
    fat: { min: 60, max: 70 },
    reason: "Test rationale",
    trainingAdvice: "Keep the plan.",
    evidence: ["coverage", "M1"],
    recommendation: "change",
    nextReviewDays: 14,
  };
  return {
    state,
    ticket,
    preview,
    reply,
    save: { type: "save", source: JSON.stringify(reply) } as const,
  };
}

test("period export preserves real sets, substitutions, recovery, weekly coverage and privacy", async () => {
  await store.saveLibrary(await version(), {
    type: "setup",
    id: "machine-chest-press",
    setup: { id: "stack", name: "Stack", notes: "PRIVATE", increment: 2.5 },
  });
  for (const [day, kg] of [
    ["2024-02-19", 40],
    ["2024-02-20", 70],
    ["2024-02-29", 71],
    ["2024-03-01", 72],
    ["2024-03-04", 73],
    ["2024-03-05", 75],
  ] as const)
    await store.saveMeasurement(await version(), { day, kg, note: "PRIVATE" });
  let s = await store.claimDraft(await version(), "2024-03-04", "UTC", {
    slot: "Upper A",
    revision: 1,
    changes: {},
  });
  const steps: (Action | Edit)[] = [
    { type: "checkIn", value: { sleep: "Good", muscles: [] } },
    "continue",
    { type: "warmup", rowId: "ua-chest" },
    { type: "entry", value: { weight: "5", amount: "7" } },
    "complete",
    {
      type: "entry",
      value: { weight: "20", amount: "6", rir: "5+", machine: { id: "stack", name: "Stack" } },
    },
    "complete",
    { type: "swap", rowId: "ua-chest", exerciseId: "flat-db-press" },
    { type: "entry", value: { weight: "10", amount: "5", rir: "Unsure" } },
    "complete",
    { type: "omit", rowId: "ua-chest" },
    { type: "review", value: { note: "PRIVATE" } },
  ];
  for (const step of steps) s = (await store.writeLog(await version(), s, step)).session;
  await store.finish(await version(), s);
  const draft = await store.claimDraft(await version(), request.endDate, "UTC", {
    slot: "Empty workout",
  });
  const { preview } = await prepare({
    ...request,
    kind: "Exercise plateau",
    exerciseId: "flat-db-press",
  });
  const { data } = preview;
  expect(data.exerciseId).toBe("flat-db-press");
  expect(data.workouts).toHaveLength(1);
  expect(data.workouts[0]).toMatchObject({
    status: "partial",
    recovery: { sleep: "Good", energy: null },
    completedWorkingSets: 2,
  });
  expect(data.workouts[0]?.plan[0]?.skipped).toBe(1);
  expect(data.workouts[0]?.sets).toMatchObject([
    { warmup: true, rir: null },
    { machineId: "stack", rir: "5+", load: "total" },
    { load: "per hand", rir: "Unsure" },
  ]);
  expect(data.evidence["W1-S2"]).toContain("20 kg total");
  expect(data.weightWeeks).toMatchObject([
    { count: 3, averageKg: 72 },
    { count: 1, averageKg: null },
  ]);
  expect(data.weighIns).toHaveLength(4);
  expect(data.actualIntake).toBeNull();
  expect(data.training.workingSets).toBe(2);
  expect(JSON.stringify(preview)).not.toContain("PRIVATE");
  expect(JSON.stringify(preview)).not.toContain(draft.id);
  expect(preview.prompt).toContain(data.exportId);
  expect((await store.readHome()).active).toEqual(draft);
});

test("bad ranges, malformed replies, invalid IDs or dates, invented evidence and embedded programme edits fail closed", async () => {
  const { ticket, preview, reply, state } = await prepare();
  const before = await store.snapshot();
  for (const patch of [
    { exportId: "wrong" },
    { formatVersion: 2 },
    { startDate: "2024-02-21" },
    { endDate: undefined },
    { reason: " " },
    { nextReviewDays: 0 },
    { nextReviewDays: 1.5 },
    { protein: null },
    { fat: undefined },
    { fat: { min: 80, max: 50 } },
    { calories: { min: "2400", max: 2500 } },
    { fat: { min: -1, max: 1 } },
    { protein: { min: 0, max: 1 } },
    { templates: [] },
    { recommendation: "maintain" },
    { evidence: ["W1"] },
    { evidence: [] },
    { evidence: ["__proto__"] },
  ]) {
    const source = JSON.stringify({ ...reply, ...patch });
    expect(() => parseReply(source, ticket, baselineTargets, preview.data.evidence)).toThrow(
      ReviewError,
    );
    await expect(store.updateReview(state, { type: "save", source })).rejects.toBeInstanceOf(
      ReviewError,
    );
  }
  await expect(store.updateReview(state, { type: "save", source: "{bad" })).rejects.toThrow(
    "valid JSON",
  );
  await expect(
    store.updateReview(state, {
      type: "prepare",
      request: { ...request, startDate: "2024-02-30" },
    }),
  ).rejects.toThrow();
  expect(await store.snapshot()).toEqual(before);
});

test("superseded, stale and replayed replies cannot change the local record", async () => {
  const first = await prepare();
  const second = await prepare();
  await expect(store.updateReview(first.state, first.save)).rejects.toBeInstanceOf(StaleData);
  await expect(store.updateReview(second.state, first.save)).rejects.toThrow("export ID");
  await store.choose("Lower B", second.state);
  expect(pendingValid(await store.readHome())).toBeUndefined();
  await expect(store.updateReview(await version(), second.save)).rejects.toThrow("stale");
  const third = await prepare();
  const race = await Promise.allSettled([
    store.updateReview(third.state, third.save),
    store.updateReview(third.state, third.save),
  ]);
  expect(race.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  await expect(store.updateReview(await version(), third.save)).rejects.toThrow();
  expect((await version()).coaching?.history).toHaveLength(1);
});

test("advice leaves targets alone, explicit decisions affect selected fields only and survive restore", async () => {
  const baselineTemplates = (await store.snapshot()).records.templates;
  const { state, ticket, save, reply } = await prepare();
  const saved = await store.updateReview(state, save);
  expect(currentTargets(saved.coaching)).toEqual(baselineTargets);
  const action = {
    type: "decide" as const,
    exportId: ticket.exportId,
    accepted: ["calories" as const],
  };
  await expect(store.updateReview(saved, { ...action, accepted: ["protein"] })).rejects.toThrow();
  const approved = await store.updateReview(saved, action);
  const expected = { ...baselineTargets, calories: reply.calories };
  expect(currentTargets(approved.coaching)).toEqual(expected);
  await expect(store.updateReview(approved, action)).rejects.toThrow();
  const follow = await prepare();
  expect(follow.preview.data.dailyTargets).toEqual(expected);
  expect(follow.preview.data.historyOfAdvice[0]?.after).toEqual(expected);
  await store.updateReview(follow.state, follow.save);
  await store.updateReview(await version(), {
    ...action,
    exportId: follow.ticket.exportId,
    accepted: [],
  });
  const records = await store.snapshot();
  expect(records.records.templates).toEqual(baselineTemplates);
  const backup = await createBackup(store);
  await store.reset(await version());
  await store.restore(await version(), JSON.stringify(backup));
  const restored = await version();
  expect(currentTargets(restored.coaching)).toEqual(expected);
  expect(restored.coaching?.history).toHaveLength(2);
  const altered = structuredClone(restored.coaching);
  if (!altered?.history[1]) throw new Error("Missing history");
  altered.history[1].before = baselineTargets;
  expect(validCoaching(altered)).toBe(false);
  await expect(
    parseBackup(
      JSON.stringify({
        ...backup,
        checksum: undefined,
        records: { ...backup.records, control: [{ ...restored, coaching: altered }] },
      }),
    ),
  ).rejects.toThrow();
});

test("failed decision and competing writes never overwrite a prior snapshot", async () => {
  const { state, save, ticket } = await prepare();
  const saved = await store.updateReview(state, save);
  const before = await store.snapshot();
  let fail = true;
  db.control.hook("updating", () => {
    if (fail) throw new DOMException("Full", "QuotaExceededError");
  });
  const action = { type: "decide" as const, exportId: ticket.exportId, accepted: ["fat" as const] };
  await expect(store.updateReview(saved, action)).rejects.toMatchObject({
    name: "QuotaExceededError",
  });
  expect(await store.snapshot()).toEqual(before);
  fail = false;
  await store.choose("Upper B", saved);
  await expect(store.updateReview(saved, action)).rejects.toBeInstanceOf(StaleData);
  expect(currentTargets((await version()).coaching)).toEqual(baselineTargets);
});
