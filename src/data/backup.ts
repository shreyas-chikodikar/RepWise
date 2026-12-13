import { type createBackup, digest } from "../application/storage";
import { parseKg } from "../domain/body";
import {
  catalogue,
  type Library,
  type Machine,
  updateLibrary,
  emptyLibrary,
} from "../domain/library";
import { initialLog, sided } from "../domain/log";
import { emptyName, prepare, type Plan } from "../domain/plan";
import { validPreferences } from "../domain/preferences";
import { baseline, slots, summarise, type Template } from "../domain/programme";
import { workout } from "../domain/workout";
import { backupShape } from "./backupShape";
import type { Session } from "./database";

type Backup = Omit<Awaited<ReturnType<typeof createBackup>>, "checksum"> & { checksum?: string };
// Keys identify records across backups. Equal table sizes can hide replacements.
function changes<T>(local: readonly T[], incoming: readonly T[], key: (row: T) => string) {
  const existing = new Map(local.map((row) => [key(row), row]));
  let added = 0;
  let changed = 0;
  for (const row of incoming) {
    const id = key(row);
    if (!existing.has(id)) added++;
    else if (canonical(row) !== canonical(existing.get(id))) changed++;
    existing.delete(id);
  }
  return { added, changed, removed: existing.size };
}

function canonical(value: unknown) {
  return JSON.stringify(value, (_, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : item,
  );
}

export function restoreChanges(local: Backup["records"], file: Backup["records"]) {
  const a = local.control[0];
  const b = file.control[0];
  requireValid(a && b);
  return {
    Workouts: changes(local.sessions, file.sessions, (row) => row.id),
    "Weigh-ins": changes(local.measurements, file.measurements, (row) => row.day),
    Templates: changes(local.templates, file.templates, (row) => `${row.slot}/${row.revision}`),
    Reviews: changes(
      a.coaching?.history ?? [],
      b.coaching?.history ?? [],
      (row) => row.request.exportId,
    ),
    "Custom exercises": changes(a.library?.custom ?? [], b.library?.custom ?? [], (row) => row.id),
    "Exercise preferences and equipment": changes(
      Object.entries(a.library?.preferences ?? {}),
      Object.entries(b.library?.preferences ?? {}),
      ([id]) => id,
    ),
  };
}

export class InvalidBackup extends Error {}

function requireValid(value: unknown): asserts value {
  if (!value) throw new InvalidBackup("The backup has missing or inconsistent records.");
}
function unique(values: readonly unknown[]) {
  requireValid(new Set(values).size === values.length);
}
function checkLibrary(library: Library) {
  let checked = emptyLibrary;
  for (const exercise of library.custom)
    checked = updateLibrary(checked, { type: "create", exercise });
  const all = new Map(catalogue(checked).map((e) => [e.id, e]));
  for (const [id, pref] of Object.entries(library.preferences)) {
    requireValid(all.has(id));
    const setups = pref.setups ?? [];
    unique(setups.map((s) => s.id));
    if (pref.preferred) requireValid(setups.some((s) => s.id === pref.preferred));
    for (const setup of setups) checked = updateLibrary(checked, { type: "setup", id, setup });
  }
  return all;
}

function checkPlan(plan: Plan, all: ReturnType<typeof checkLibrary>) {
  if (plan.slot !== emptyName) summarise(plan);
  else {
    requireValid(plan.revision === 0);
    if (plan.rows.length) summarise({ ...plan, slot: "Upper A", revision: 1 });
  }
  for (const row of plan.rows) {
    unique(row.choices.map((c) => c.exerciseId));
    for (const c of row.choices) {
      const exercise = all.get(c.exerciseId);
      requireValid(exercise && exercise.unit === c.unit && exercise.name === c.name);
    }
  }
}

function compareRows(plan: Template, prepared: Template) {
  requireValid(prepared.rows.length === plan.rows.length);
  for (const [i, row] of plan.rows.entries()) {
    const original = prepared.rows[i];
    requireValid(
      original &&
        row.id === original.id &&
        row.sets === original.sets &&
        row.optional === original.optional &&
        String(row.rir) === String(original.rir) &&
        row.choices.length === original.choices.length &&
        row.choices.every(
          (choice, n) =>
            choice.exerciseId === original.choices[n]?.exerciseId &&
            String(choice.target) === String(original.choices[n]?.target),
        ),
    );
  }
}

function checkSession(
  s: Session,
  library: Library,
  templates: Map<string, Template>,
  all: ReturnType<typeof checkLibrary>,
) {
  const plan = s.snapshot;
  checkPlan(plan, all);
  if (plan.slot === emptyName) requireValid(s.source === "empty" && !Object.keys(s.changes).length);
  else {
    const base = templates.get(`${plan.slot}/${plan.revision}`);
    requireValid(s.source === "template" && base);
    const prepared = prepare(base, s.changes);
    requireValid(prepared.effectiveDay === plan.effectiveDay);
    compareRows(plan, prepared);
  }
  const log = s.log ?? initialLog;
  const rows = new Map(plan.rows.map((r) => [r.id, r]));
  function choice(rowId: string, exerciseId: string, machine?: Machine) {
    const option = rows.get(rowId)?.choices.find((c) => c.exerciseId === exerciseId);
    requireValid(option);
    if (machine)
      requireValid(
        library.preferences[exerciseId]?.setups?.some((setup) => setup.id === machine.id),
      );
    return option;
  }
  if (s.currentRowId) requireValid(rows.has(s.currentRowId));
  const { order, active, rows: adjustments } = log.layout ?? {};
  if (order) {
    unique(order);
    requireValid(order.every((id) => rows.has(id)));
  }
  if (active) requireValid(rows.has(active));
  for (const [id, a] of Object.entries(adjustments ?? {})) {
    requireValid(rows.has(id));
    if (a.exerciseId) choice(id, a.exerciseId);
    if (a.correction) choice(id, a.correction.exerciseId);
    for (const [n, p] of Object.entries(a.presets ?? {})) {
      requireValid(/^[1-9]\d*$/.test(n) && Number.isSafeInteger(Number(n)));
      choice(id, p.exerciseId, p.machine);
    }
    if (s.status !== "draft") requireValid(!a.correction && !a.warming && !a.presets);
  }
  for (const [key, entry] of Object.entries(log.unfinished)) {
    let exerciseId: string | undefined;
    if (/^\d+$/.test(key)) {
      let offset = Number(key);
      for (const row of plan.rows) {
        if (offset < row.sets) {
          exerciseId = row.choices[0]?.exerciseId;
          break;
        }
        offset -= row.sets;
      }
    } else {
      const parts: unknown = JSON.parse(key);
      requireValid(
        Array.isArray(parts) && parts.length === 3 && /^(?:(?:warmup|extra)-)?\d+$/.test(parts[2]),
      );
      exerciseId = choice(parts[0], parts[1]).exerciseId;
    }
    requireValid(exerciseId);
    if (entry.machine)
      requireValid(
        library.preferences[exerciseId]?.setups?.some((m) => m.id === entry.machine?.id),
      );
  }
  unique(log.sets.map((set) => JSON.stringify([set.rowId, !!set.warmup, set.number])));
  for (const set of log.sets) {
    const option = choice(set.rowId, set.exerciseId, set.machine);
    requireValid(set.unit === option.unit && sided(set.unit) === (set.right !== undefined));
    const row = rows.get(set.rowId);
    requireValid(row && !!set.extra === (!set.warmup && set.number > row.sets));
    requireValid(set.warmup || set.number <= row.sets + (adjustments?.[set.rowId]?.extra ?? 0));
    if (set.assistanceKg !== undefined)
      requireValid(set.assistanceKg > 0 && set.kg === 0 && (!set.load || set.load === "assisted"));
    else requireValid(set.load !== "assisted");
  }
  const actual = log.sets.filter((r) => !r.warmup).length;
  const model = workout(plan, log, s.completedWorkingSets);
  requireValid(
    s.completedWorkingSets >= actual &&
      s.completedWorkingSets <= model.total &&
      model.rows.every((r) => r.remaining >= 0),
  );
  if (s.status === "draft") {
    requireValid(!s.finishedAt && s.nextAfterSave === undefined && !s.note);
    if (log.phase === "asking") requireValid(!log.sets.length);
  } else {
    requireValid(
      s.finishedAt &&
        actual > 0 &&
        !s.currentRowId &&
        !log.review &&
        log.phase !== "asking" &&
        !Object.keys(log.unfinished).length,
    );
    requireValid((s.status === "complete") === (s.completedWorkingSets === model.total));
  }
}

function validate(file: Backup) {
  const { records, counts } = file;
  for (const key of ["control", "templates", "sessions", "measurements"] as const)
    requireValid(records[key].length === counts[key]);
  const [state] = records.control;
  requireValid(state && validPreferences(state));
  const library = state.library ?? emptyLibrary;
  const all = checkLibrary(library);
  const templates = new Map<string, Template>();
  for (const template of records.templates) {
    const reference = baseline.find((t) => t.slot === template.slot);
    requireValid(reference);
    if (template.revision === 1) compareRows(template, reference);
    checkPlan(template, all);
    templates.set(`${template.slot}/${template.revision}`, template);
  }
  requireValid(templates.size === records.templates.length);
  for (const slot of slots) {
    const versions = records.templates
      .filter((t) => t.slot === slot)
      .map((t) => t.revision)
      .sort((a, b) => a - b);
    requireValid(versions.length && versions.every((v, i) => v === i + 1));
  }
  unique(records.measurements.map((m) => m.day));
  for (const m of records.measurements) requireValid(parseKg(String(m.kg)) === m.kg);
  const sessions = new Map(records.sessions.map((s) => [s.id, s]));
  requireValid(sessions.size === records.sessions.length);
  const drafts = records.sessions.filter((s) => s.status === "draft");
  requireValid(drafts.length <= 1 && (drafts[0]?.id ?? null) === state.openSessionId);
  const verified = new Set<string>();
  for (const session of records.sessions) {
    checkSession(session, library, templates, all);
    const path = new Set<string>();
    let current = session;
    while (current.repeatedFrom && !verified.has(current.id)) {
      requireValid(!path.has(current.id));
      path.add(current.id);
      const source = sessions.get(current.repeatedFrom);
      requireValid(
        source &&
          source.status !== "draft" &&
          source.snapshot.slot === current.snapshot.slot &&
          source.snapshot.revision === current.snapshot.revision,
      );
      current = source;
    }
    for (const id of path) verified.add(id);
  }
}

export async function parseBackup(source: string): Promise<Backup> {
  try {
    const file = JSON.parse(source) as Backup;
    if (
      file?.format !== "repwise-backup" ||
      file.formatVersion !== 1 ||
      ![2, 3].includes(file.schemaVersion)
    )
      throw new InvalidBackup("Choose a supported RepWise JSON backup.");
    if (file.checksum !== undefined) {
      const { checksum, ...payload } = file;
      if ((await digest(payload)) !== checksum)
        throw new InvalidBackup("The file failed its integrity check. Choose an unchanged backup.");
    }
    // Mirror the on-device v2 to v3 upgrade for older template-only drafts.
    if (file.schemaVersion === 2)
      for (const session of file.records.sessions) {
        requireValid(session.source === undefined && session.changes === undefined);
        session.source = "template";
        session.changes = {};
      }
    requireValid(backupShape(file));
    validate(file);
    return file;
  } catch (e) {
    if (e instanceof InvalidBackup) throw e;
    throw new InvalidBackup("This file is unreadable or contains invalid records.");
  }
}
