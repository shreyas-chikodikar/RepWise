import {
  type Action,
  type Edit,
  initialLog,
  loadType,
  updateLog,
  type LoggedSet,
} from "../domain/log";
import { finishPlan, latestSession, targetFor } from "../domain/review";
import { workout } from "../domain/workout";
import { type Prescription, type Slot, slots, type Template, summarise } from "../domain/programme";
import { type Control, RepWiseDatabase, type Session, type Version } from "./database";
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
    changes: Partial<Pick<Control, "openSessionId" | "next" | "library">>,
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
      const { status, working, selected } = finishPlan(active, state.next, latestSession(history));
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

  async readLibrary() {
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

  async previousSet(
    exerciseId: string,
    unit: LoggedSet["unit"],
    number: number,
    load?: LoggedSet["load"],
    slot?: Plan["slot"],
    target?: readonly [number, number],
    machineId?: string,
  ) {
    let previous: LoggedSet | undefined;
    await this.db.sessions
      .where("status")
      .anyOf("complete", "partial")
      .each((session) => {
        if (slot !== undefined && session.snapshot.slot !== slot) return;
        for (const set of session.log?.sets ?? []) {
          if (
            !set.warmup &&
            (!target ||
              target.every(
                (value, index) => targetFor(session.snapshot, set)?.[index] === value,
              )) &&
            (load === undefined || (set.load ?? loadType({}, set.exerciseId)) === load) &&
            set.machine?.id === machineId &&
            set.exerciseId === exerciseId &&
            set.unit === unit &&
            set.number === number &&
            (!previous || set.savedAt > previous.savedAt)
          )
            previous = set;
        }
      });
    return previous;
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
