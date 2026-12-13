import type { ReviewAction } from "../domain/reviewExport";
import { type Preferences, validPreferences, newLog } from "../domain/preferences";
import { baseline } from "../domain/programme";
import { freshControl } from "./database";
import {
  type Action,
  type Edit,
  initialLog,
  recordEntry,
  updateLog,
  type Entry,
} from "../domain/log";
import {
  finishPlan,
  latestSession,
  matchKey,
  type Match,
  workingHistory,
  savedLoad,
} from "../domain/review";
import { workout } from "../domain/workout";
import { type Prescription, type Slot, slots, type Template, summarise } from "../domain/programme";
import { parseKg, validDay, type Reading } from "../domain/body";
import { localDay } from "../domain/dates";
import {
  type Measurement,
  type Control,
  RepWiseDatabase,
  type Session,
  type Version,
} from "./database";
import { prescriptionFor } from "../domain/catalogue";
import { catalogue, type LibraryEdit, updateLibrary } from "../domain/library";
import { emptyName, prepare, type StartPlan, type Plan } from "../domain/plan";

export class StaleData extends Error {
  constructor() {
    super("Local data has changed. Reload before trying again.");
  }
}

function verify(state: Control, expected: Version) {
  if (state.generation !== expected.generation || state.revision !== expected.revision)
    throw new StaleData();
}

export class Repository {
  constructor(private readonly db: RepWiseDatabase) {}

  async checkStorage() {
    const db = this.db;
    if (!db.isOpen()) await db.open();
    return db.transaction("rw", db.control, db.templates, db.sessions, async () => {
      const state = await this.control();
      const active = await this.draft(state);
      for (const slot of slots) summarise(await this.current(slot));
      // Commit a write of the identical row without changing revision or selection.
      await db.control.put(state);
      return { draft: !!active };
    });
  }

  async snapshot() {
    const db = this.db;
    if (!db.isOpen()) await db.open();
    return db.transaction("r", db.control, db.templates, db.sessions, db.measurements, async () => {
      const [control, templates, sessions, measurements] = await Promise.all([
        db.control.toArray(),
        db.templates.toArray(),
        db.sessions.toArray(),
        db.measurements.toArray(),
      ]);
      return { schemaVersion: db.verno, records: { control, templates, sessions, measurements } };
    });
  }

  private async control() {
    const row = await this.db.control.get("local");
    if (
      !row?.generation ||
      !Number.isSafeInteger(row.revision) ||
      (row.next !== null && !slots.includes(row.next))
    )
      throw new Error("Invalid rotation");
    return row;
  }

  private async current(slot: Slot) {
    const result = await this.db.templates
      .where("[slot+revision]")
      .between([slot, 1], [slot, Infinity])
      .last();
    if (!result) throw new Error("Missing template");
    return result;
  }

  private async draft(state: Control) {
    const drafts = await this.db.sessions.where("status").equals("draft").limit(2).toArray();
    const active = drafts[0];
    if (drafts.length > 1 || (active?.id ?? null) !== state.openSessionId)
      throw new Error("Inconsistent draft ownership");
    return active;
  }

  private async commit(
    state: Control,
    changes: Partial<
      Pick<Control, "openSessionId" | "next" | "library" | "backupDay" | "coaching"> & Preferences
    >,
  ) {
    const next = {
      ...state,
      ...changes,
      revision: state.revision + 1,
      changedAt: new Date().toISOString(),
    };
    await this.db.control.put(next);
    return next;
  }

  async updateReview(expected: Version, action: ReviewAction) {
    const { applyReview } = await import("../domain/reviewExport");
    const db = this.db;
    return db.transaction(
      "rw",
      db.control,
      db.sessions,
      db.templates,
      db.measurements,
      async () => {
        const data = await this.readHome();
        verify(data.state, expected);
        const coaching = applyReview(data, action, new Date());
        return this.commit(data.state, { coaching });
      },
    );
  }

  async readSettings() {
    const db = this.db;
    if (!db.isOpen()) await db.open();
    return db.transaction(
      "r",
      db.control,
      db.templates,
      db.sessions,
      db.measurements,
      async () => ({
        state: await this.control(),
        counts: {
          templates: await db.templates.count(),
          sessions: await db.sessions.count(),
          measurements: await db.measurements.count(),
        },
      }),
    );
  }

  savePreferences(
    expected: Version,
    { weeklyGoal, focusByDefault, skipCheckIn, reminderDays }: Preferences,
  ) {
    const prefs = { weeklyGoal, focusByDefault, skipCheckIn, reminderDays };
    return this.db.transaction("rw", this.db.control, async () => {
      const state = await this.control();
      verify(state, expected);
      if (!validPreferences(prefs)) throw new Error("Invalid preferences");
      return this.commit(state, prefs);
    });
  }

  confirmBackup(expected: Version, day: string) {
    return this.db.transaction("rw", this.db.control, async () => {
      const state = await this.control();
      verify(state, expected);
      if (!validDay(day, localDay(new Date()))) throw new Error("Invalid backup date");
      await this.commit(state, { backupDay: day });
    });
  }

  async restore(expected: Version, source: string) {
    // Re-parse the immutable preview source before entering the write transaction.
    const { parseBackup } = await import("./backup");
    const { records } = await parseBackup(source);
    const [control] = records.control;
    if (!control) throw new Error("Missing control");
    await this.replace(expected, { ...control, generation: crypto.randomUUID() }, records);
  }

  reset(expected: Version) {
    return this.replace(expected, freshControl(), {
      templates: baseline,
      sessions: [],
      measurements: [],
    });
  }

  private replace(
    expected: Version,
    state: Control,
    data: {
      templates: readonly Template[];
      sessions: Session[];
      measurements: Measurement[];
    },
  ) {
    const db = this.db;
    return db.transaction(
      "rw",
      db.control,
      db.templates,
      db.sessions,
      db.measurements,
      async () => {
        const current = await this.control();
        verify(current, expected);
        if (await this.draft(current)) throw new StaleData();
        await db.templates.clear();
        await db.sessions.clear();
        await db.measurements.clear();
        await db.templates.bulkAdd([...data.templates]);
        await db.sessions.bulkAdd(data.sessions);
        await db.measurements.bulkAdd(data.measurements);
        await db.control.put(state);
      },
    );
  }

  async readMeasurements() {
    const db = this.db;
    if (!db.isOpen()) await db.open();
    return db.transaction("r", db.control, db.measurements, async () => ({
      state: await this.control(),
      weights: await db.measurements.orderBy("day").toArray(),
    }));
  }

  saveMeasurement(expected: Version, { day, kg, note }: Reading, original?: Measurement) {
    const db = this.db;
    return db.transaction("rw", db.control, db.measurements, async () => {
      const state = await this.control();
      verify(state, expected);
      const now = new Date();
      if (!validDay(day, localDay(now)) || !Number.isFinite(kg) || parseKg(String(kg)) !== kg)
        throw new Error("Invalid weigh-in");
      if (original) {
        const saved = await db.measurements.get(original.day);
        if (!saved || saved.revision !== original.revision) throw new StaleData();
        if (original.day !== day) await db.measurements.delete(original.day);
      }
      if (original?.day !== day && (await db.measurements.get(day))) throw new StaleData();
      const trimmed = note?.trim();
      await db.measurements.put({
        day,
        kg,
        ...(trimmed ? { note: trimmed } : {}),
        revision: (original?.revision ?? 0) + 1,
        changedAt: now.toISOString(),
      });
      await this.commit(state, {});
    });
  }

  async readHome() {
    const db = this.db;
    // A failed automatic open can leave Dexie closed until explicitly retried.
    if (!db.isOpen()) await db.open();
    return db.transaction("r", db.control, db.templates, db.sessions, db.measurements, async () => {
      const state = await this.control();
      const [templates, active, history, weights] = await Promise.all([
        Promise.all(slots.map((s) => this.current(s))),
        this.draft(state),
        db.sessions.where("status").anyOf("complete", "partial").toArray(),
        db.measurements.orderBy("day").toArray(),
      ]);
      return {
        state,
        templates,
        active,
        weights,
        latest: latestSession(history),
        history,
        completedDays: history.filter((s) => s.completedWorkingSets > 0).map((s) => s.day),
      };
    });
  }

  choose(slot: Slot, expected: Version) {
    const db = this.db;
    return db.transaction("rw", db.control, db.templates, db.sessions, async () => {
      const state = await this.control();
      verify(state, expected);
      if (await this.draft(state)) throw new StaleData();
      summarise(await this.current(slot));
      if (state.next !== slot) await this.commit(state, { next: slot });
    });
  }

  // Append only. The compound key also prevents conflicting revisions.
  revise(slot: Slot, rows: readonly Prescription[], effectiveDay: string, expected: Version) {
    const db = this.db;
    return db.transaction("rw", db.control, db.templates, async () => {
      const state = await this.control();
      verify(state, expected);
      const original = await this.current(slot);
      const template: Template = { slot, rows, effectiveDay, revision: original.revision + 1 };
      summarise(template);
      await db.templates.add(template);
      await this.commit(state, {});
      return template;
    });
  }

  async readTraining() {
    const db = this.db;
    if (!db.isOpen()) await db.open();
    return db.transaction("r", db.control, db.templates, db.sessions, async () => {
      const state = await this.control();
      const templates = await Promise.all(slots.map((s) => this.current(s)));
      for (const template of templates) summarise(template);
      return { state, templates, active: await this.draft(state) };
    });
  }

  claimDraft(expected: Version, day: string, zone: string, plan?: StartPlan) {
    const db = this.db;
    return db.transaction("rw", db.control, db.templates, db.sessions, async () => {
      const state = await this.control();
      if (state.generation !== expected.generation) throw new StaleData();
      const active = await this.draft(state);
      if (active) return active;
      verify(state, expected);
      let snapshot: Plan;
      if (plan?.slot === emptyName) {
        snapshot = { slot: emptyName, revision: 0, rows: [], effectiveDay: day };
      } else {
        const slot = plan?.slot ?? state.next;
        if (!slot) throw new Error("Choose a workout first");
        const template = await this.current(slot);
        if (plan && plan.revision !== template.revision) throw new StaleData();
        snapshot = prepare(template, plan?.changes ?? {});
      }
      const draft: Session = {
        id: crypto.randomUUID(),
        day,
        zone,
        status: "draft",
        snapshot,
        source: snapshot.slot === emptyName ? "empty" : "template",
        changes: plan && plan.slot !== emptyName ? plan.changes : {},
        ...((state.focusByDefault || state.skipCheckIn) && { log: newLog(state) }),
        currentRowId: snapshot.rows[0]?.id ?? null,
        completedWorkingSets: 0,
        revision: 1,
        changedAt: new Date().toISOString(),
      };
      await db.sessions.add(draft);
      await this.commit(state, { openSessionId: draft.id });
      return draft;
    });
  }

  async readReview(id: string) {
    const db = this.db;
    if (!db.isOpen()) await db.open();
    return db.transaction("r", db.control, db.sessions, async () => {
      const state = await this.control();
      const active = await this.draft(state);
      if (!active || active.id !== id) {
        const closed = await db.sessions.get(id);
        return closed?.finishedAt ? ("saved" as const) : ("missing" as const);
      }
      const history = await db.sessions.where("status").anyOf("complete", "partial").toArray();
      return { session: active, version: state, history };
    });
  }

  // A retry can acknowledge an already committed revision, but must never
  // change rotation again or clear a different draft that has since started.
  async finish(expected: Version, target: Session) {
    const db = this.db;
    if (!db.isOpen()) await db.open();
    return db.transaction("rw", db.control, db.sessions, async () => {
      const state = await this.control();
      if (state.generation !== expected.generation || target.status !== "draft")
        throw new StaleData();
      const existing = await db.sessions.get(target.id);
      if (
        existing?.finishedAt &&
        existing.status !== "draft" &&
        existing.revision === target.revision + 1
      )
        return existing;
      verify(state, expected);
      const active = await this.draft(state);
      if (!active || active.id !== target.id || active.revision !== target.revision)
        throw new StaleData();
      const history = await db.sessions.where("status").anyOf("complete", "partial").toArray();
      const { status, working, selected } = finishPlan(
        active,
        state.next,
        latestSession(history.filter((h) => h.day <= active.day)),
      );
      if (
        !active.log ||
        !working.length ||
        !active.completedWorkingSets ||
        active.log.phase === "asking"
      )
        throw new Error("Log a working set before saving");
      const now = new Date().toISOString();
      const saved: Session = {
        ...active,
        status,
        finishedAt: now,
        changedAt: now,
        revision: active.revision + 1,
        note: active.log.review?.note.trim() || undefined,
        nextAfterSave: selected,
        currentRowId: null,
        log: {
          ...active.log,
          review: undefined,
          unfinished: {},
          layout: {
            order: active.log.layout?.order,
            rows: Object.fromEntries(
              Object.entries(active.log.layout?.rows ?? {}).map(
                ([id, { exerciseId, skipped, extra }]) => [id, { exerciseId, skipped, extra }],
              ),
            ),
          },
        },
      };
      await db.sessions.put(saved);
      await this.commit(state, { openSessionId: null, next: selected });
      return saved;
    });
  }

  async readHistory() {
    const db = this.db;
    if (!db.isOpen()) await db.open();
    return db.transaction("r", db.control, db.sessions, async () => ({
      state: await this.control(),
      history: await db.sessions.where("status").anyOf("complete", "partial").toArray(),
    }));
  }

  saveLibrary(expected: Version, edit: LibraryEdit) {
    const db = this.db;
    return db.transaction("rw", db.control, async () => {
      const state = await this.control();
      verify(state, expected);
      return this.commit(state, { library: updateLibrary(state.library, edit) });
    });
  }

  async previousSet(match: Match, number: number, day: string) {
    const key = matchKey(match);
    const history = await this.db.sessions.where("status").anyOf("complete", "partial").toArray();
    for (const result of workingHistory(
      history.filter((s) => s.day <= day && s.snapshot.slot === match.slot),
    )) {
      if (result.key === key && result.set.number === number) return result.set;
    }
    return undefined;
  }

  private async savedSession(target: Session) {
    const stored = await this.db.sessions.get(target.id);
    if (
      !stored ||
      stored.status === "draft" ||
      stored.revision !== target.revision ||
      !stored.completedWorkingSets
    )
      throw new StaleData();
    return stored;
  }

  async correct(
    expected: Version,
    target: Session,
    edit: { note: string } | { index: number; entry: Entry },
  ) {
    const db = this.db;
    if (!db.isOpen()) await db.open();
    return db.transaction("rw", db.control, db.sessions, async () => {
      const state = await this.control();
      verify(state, expected);
      const stored = await this.savedSession(target);
      if ("note" in edit) stored.note = edit.note.trim() || undefined;
      else {
        const { entry, index } = edit;
        const set = stored.log?.sets[index];
        if (!set || !stored.log) throw new Error("Unknown set");
        if (entry.machine && entry.machine.id !== set.machine?.id) {
          const setup = state.library?.preferences[set.exerciseId]?.setups?.find(
            (s) => s.id === entry.machine?.id,
          );
          if (!setup || setup.name !== entry.machine.name) throw new Error("Unknown equipment");
        }
        const sets = [...stored.log.sets];
        sets[index] = recordEntry(
          entry.machine?.id === set.machine?.id ? { ...entry, machine: set.machine } : entry,
          set,
        );
        stored.log = { ...stored.log, sets };
      }
      const corrected = {
        ...stored,
        revision: stored.revision + 1,
        changedAt: new Date().toISOString(),
      };
      await db.sessions.put(corrected);
      await this.commit(state, {});
      return corrected;
    });
  }

  async repeat(expected: Version, target: Session, day: string, zone: string) {
    const db = this.db;
    if (!db.isOpen()) await db.open();
    return db.transaction("rw", db.control, db.sessions, async () => {
      const state = await this.control();
      verify(state, expected);
      if (await this.draft(state)) throw new StaleData();
      const saved = await this.savedSession(target);
      const log = saved.log ?? initialLog;
      const model = workout(saved.snapshot, log, saved.completedWorkingSets);
      // Recreate the prescription, including mid-row switches, without copying results.
      const rows = Object.fromEntries(
        model.rows.map(({ row, settings, records }) => [
          row.id,
          {
            exerciseId: settings.exerciseId,
            extra: settings.extra,
            presets: Object.fromEntries(
              records
                .filter((s) => !s.warmup)
                .map((s) => [
                  s.number,
                  {
                    exerciseId: s.exerciseId,
                    machine: s.machine,
                    load: savedLoad(s),
                  },
                ]),
            ),
          },
        ]),
      );
      const draft: Session = {
        id: crypto.randomUUID(),
        day,
        zone,
        status: "draft",
        source: saved.source,
        snapshot: saved.snapshot,
        changes: saved.changes,
        repeatedFrom: saved.id,
        log: {
          ...newLog(state),
          layout: { focus: state.focusByDefault, order: log.layout?.order, rows },
        },
        currentRowId: model.rows[0]?.row.id ?? null,
        completedWorkingSets: 0,
        revision: 1,
        changedAt: new Date().toISOString(),
      };
      await db.sessions.add(draft);
      await this.commit(state, { openSessionId: draft.id });
      return draft;
    });
  }

  async writeLog(expected: Version, target: Session, operation: Edit | Action) {
    const db = this.db;
    if (!db.isOpen()) await db.open();
    return db.transaction("rw", db.control, db.sessions, async () => {
      const state = await this.control();
      verify(state, expected);
      const active = await this.draft(state);
      if (!active || active.id !== target.id || active.revision !== target.revision)
        throw new StaleData();
      const now = new Date().toISOString();
      if (typeof operation === "object" && operation.type === "entry" && operation.value.machine) {
        const { id } = operation.value.machine;
        const position = workout(
          active.snapshot,
          active.log ?? initialLog,
          active.completedWorkingSets,
        ).current;
        if (
          !position ||
          !state.library?.preferences[position.exercise.exerciseId]?.setups?.some(
            (s) => s.id === id,
          )
        )
          throw new Error("Unknown equipment for this exercise");
      }
      const { log, completed } = updateLog(
        active.snapshot,
        active.completedWorkingSets,
        active.log ?? initialLog,
        operation,
        now,
      );
      const session: Session = {
        ...active,
        log,
        completedWorkingSets: completed,
        currentRowId: workout(active.snapshot, log, completed).current?.row.id ?? null,
        changedAt: now,
        revision: active.revision + 1,
      };
      await db.sessions.put(session);
      const version = await this.commit(state, {});
      return { session, version };
    });
  }

  private changeDraft(
    expected: Version,
    target: Session,
    action: { type: "discard" } | { type: "add"; exerciseId: string },
  ) {
    const db = this.db;
    return db.transaction("rw", db.control, db.sessions, async () => {
      const state = await this.control();
      verify(state, expected);
      const active = await this.draft(state);
      if (!active || active.id !== target.id || active.revision !== target.revision)
        throw new StaleData();
      if (action.type === "discard") {
        await db.sessions.delete(active.id);
        await this.commit(state, { openSessionId: null });
        return;
      }
      const exercise = catalogue(state.library).find((e) => e.id === action.exerciseId);
      if (!exercise || active.snapshot.slot !== emptyName)
        throw new Error("Invalid custom exercise");
      const row = { ...prescriptionFor(exercise), id: crypto.randomUUID() };
      await db.sessions.put({
        ...active,
        revision: active.revision + 1,
        changedAt: new Date().toISOString(),
        currentRowId: active.currentRowId ?? row.id,
        snapshot: { ...active.snapshot, rows: [...active.snapshot.rows, row] },
      });
      await this.commit(state, {});
    });
  }

  addExercise(expected: Version, target: Session, exerciseId: string) {
    return this.changeDraft(expected, target, { type: "add", exerciseId });
  }
  discard(expected: Version, target: Session) {
    return this.changeDraft(expected, target, { type: "discard" });
  }
}

export const repository = new Repository(new RepWiseDatabase());
