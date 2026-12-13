import { validCoaching } from "../domain/coaching";
import { validDay } from "../domain/body";
import { muscles } from "../domain/catalogue";
import { rirOptions } from "../domain/log";
import { emptyName } from "../domain/plan";
import { slots } from "../domain/programme";

// JSON has no TypeScript types. Validate every field before invoking domain code,
// including dynamic keys in maps that the app later indexes by exercise ID.
type Rule = (value: unknown) => boolean;
const text: Rule = (v) => typeof v === "string";
const boolean: Rule = (v) => typeof v === "boolean";
const id: Rule = (v) =>
  typeof v === "string" && !!v.trim() && !Object.hasOwn(Object.prototype, v) && v !== "prototype";
const date: Rule = (v) => typeof v === "string" && validDay(v, "9999-12-31");
const timestamp: Rule = (v) =>
  typeof v === "string" && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
const count: Rule = (v) =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v < Number.MAX_SAFE_INTEGER;
const positive: Rule = (v) => count(v) && v !== 0;
const kg: Rule = (v) => typeof v === "number" && v >= 0 && v <= Number.MAX_SAFE_INTEGER;
const range: Rule = (v) => Array.isArray(v) && v.length === 2 && v.every(count);
const oneOf =
  (...options: unknown[]): Rule =>
  (v) =>
    options.includes(v);
const optional =
  (check: Rule): Rule =>
  (v) =>
    v === undefined || check(v);
const nullable =
  (check: Rule): Rule =>
  (v) =>
    v === null || check(v);
const list =
  (check: Rule): Rule =>
  (v) =>
    Array.isArray(v) && v.every(check);
function object(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}
const fields =
  (rules: Record<string, Rule>): Rule =>
  (v) =>
    object(v) &&
    Object.keys(v).every((key) => Object.hasOwn(rules, key)) &&
    Object.entries(rules).every(([key, check]) => check(v[key]));
const map =
  (check: Rule): Rule =>
  (v) =>
    object(v) && Object.entries(v).every(([key, value]) => id(key) && check(value));

const slot = oneOf(...slots);
const unit = oneOf("reps", "reps-per-leg", "seconds", "seconds-per-side");
const load = oneOf("total", "per hand", "assisted");
const machine = fields({ id, name: id });
const setup = fields({ id, name: id, notes: text, increment: optional(kg) });
const preference = fields({
  favourite: optional(boolean),
  available: optional(boolean),
  setups: optional(list(setup)),
  preferred: optional(id),
});
const exercise = fields({
  id,
  name: id,
  primary: id,
  secondary: list(id),
  equipment: id,
  unit,
  method: id,
  setup: text,
  family: optional(text),
});
const library = fields({ custom: list(exercise), preferences: map(preference) });
const control = fields({
  id: oneOf("local"),
  generation: id,
  revision: count,
  next: nullable(slot),
  openSessionId: nullable(id),
  weeklyGoal: positive,
  changedAt: timestamp,
  library: optional(library),
  focusByDefault: optional(boolean),
  skipCheckIn: optional(boolean),
  reminderDays: optional(count),
  backupDay: optional(date),
  coaching: optional(validCoaching),
});
const measurement = fields({
  day: date,
  kg,
  note: optional(text),
  revision: positive,
  changedAt: timestamp,
});
const choice = fields({ exerciseId: id, name: id, unit, target: range });
const row = fields({ id, sets: positive, rir: range, optional: boolean, choices: list(choice) });
const plan = fields({
  slot: oneOf(...slots, emptyName),
  revision: count,
  effectiveDay: date,
  rows: list(row),
});
const checkIn = fields({
  sleep: optional(oneOf("Poor", "Okay", "Good")),
  energy: optional(oneOf("Low", "Okay", "High")),
  soreness: optional(oneOf("None", "Mild", "High")),
  muscles: list(oneOf(...muscles)),
});
const entry = fields({
  weight: text,
  amount: text,
  right: optional(text),
  rir: optional(oneOf(...rirOptions)),
  machine: optional(machine),
  assisted: optional(boolean),
  assistance: optional(text),
  perHand: optional(boolean),
});
const set = fields({
  rowId: id,
  exerciseId: id,
  number: positive,
  kg,
  unit,
  amount: positive,
  right: optional(positive),
  assistanceKg: optional(kg),
  load: optional(load),
  machine: optional(machine),
  warmup: optional(boolean),
  extra: optional(boolean),
  rir: optional(oneOf(...rirOptions)),
  savedAt: timestamp,
});
const preset = fields({ exerciseId: id, machine: optional(machine), load: optional(load) });
const adjustment = fields({
  exerciseId: optional(id),
  extra: optional(count),
  skipped: optional(boolean),
  warming: optional(boolean),
  presets: optional(map(preset)),
  correction: optional(fields({ number: positive, exerciseId: id, resumeWarmup: boolean })),
});
const layout = fields({
  active: optional(id),
  order: optional(list(id)),
  rows: optional(map(adjustment)),
  focus: optional(boolean),
});
const log = fields({
  phase: oneOf("asking", "answered", "skipped"),
  checkIn,
  unfinished: map(entry),
  sets: list(set),
  layout: optional(layout),
  review: optional(fields({ note: text, override: optional(slot) })),
});
const session = fields({
  id,
  day: date,
  zone: id,
  status: oneOf("draft", "partial", "complete"),
  source: oneOf("template", "empty"),
  snapshot: plan,
  changes: map(nullable(id)),
  currentRowId: nullable(id),
  completedWorkingSets: count,
  log: optional(log),
  note: optional(text),
  finishedAt: optional(timestamp),
  nextAfterSave: optional(nullable(slot)),
  repeatedFrom: optional(id),
  revision: positive,
  changedAt: timestamp,
});

export const backupShape = fields({
  format: oneOf("repwise-backup"),
  formatVersion: oneOf(1),
  schemaVersion: oneOf(2, 3),
  exportId: id,
  exportedAt: timestamp,
  checksum: optional(text),
  counts: fields({ control: oneOf(1), templates: positive, sessions: count, measurements: count }),
  records: fields({
    control: list(control),
    templates: list(plan),
    sessions: list(session),
    measurements: list(measurement),
  }),
});
