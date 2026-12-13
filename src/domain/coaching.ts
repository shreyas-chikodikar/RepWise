import { validDay } from "./body";
import { localDay, offsetDay } from "./dates";

export const nutrients = ["calories", "protein", "fat"] as const;
export type Nutrient = (typeof nutrients)[number];
export const labels = { calories: "Energy", protein: "Protein", fat: "Fat" };
export type Targets = Record<Nutrient, { min: number; max: number }>;
export const baselineTargets: Targets = {
  calories: { min: 2350, max: 2450 },
  protein: { min: 110, max: 120 },
  fat: { min: 55, max: 70 },
};
export const reviews = {
  "Weekly training": 7,
  "Two-week lean bulk": 14,
  "Exercise plateau": 28,
  "Full programme": 42,
} as const;
export const adherenceOptions = ["Unknown", "Consistent", "Mixed", "Rarely"] as const;
export interface Request {
  kind: keyof typeof reviews;
  startDate: string;
  endDate: string;
  adherence: (typeof adherenceOptions)[number];
  exerciseId: string | null;
  profile: string;
}
export interface Ticket extends Request {
  exportId: string;
  generation: string;
  revision: number;
  createdAt: string;
}
export type Evidence = Record<string, string>;
export interface Reply extends Targets {
  exportId: string;
  formatVersion: 1;
  startDate: string;
  endDate: string;
  recommendation: "maintain" | "change";
  reason: string;
  trainingAdvice: string;
  evidence: string[];
  nextReviewDays: number;
}
export interface Advice {
  request: Ticket;
  before: Targets;
  reply: Reply;
  evidence: Evidence;
  limitedCoverage: boolean;
  savedAt: string;
  savedDay: string;
  decision?: { effectiveDay: string; decidedAt: string; accepted: Nutrient[] };
}
export interface Coaching {
  pending?: Ticket;
  history: Advice[];
}
export class ReviewError extends Error {}

export function displayRange(t: Targets, n: Nutrient) {
  return `${t[n].min}–${t[n].max} ${n === "calories" ? "kcal" : "g"}`;
}
export function changed(a: Targets, b: Targets, n: Nutrient) {
  return a[n].min !== b[n].min || a[n].max !== b[n].max;
}
export function afterDecision(a: Advice): Targets {
  const result = { ...a.before };
  for (const n of a.decision?.accepted ?? []) result[n] = a.reply[n];
  return result;
}
export function currentTargets(coaching?: Coaching) {
  const last = coaching?.history.at(-1);
  return last ? afterDecision(last) : baselineTargets;
}
export function nextReview(a: Advice) {
  return localDay(offsetDay(new Date(`${a.savedDay}T12:00`), a.reply.nextReviewDays));
}
export function check(value: unknown, message = "Invalid review data."): asserts value {
  if (!value) throw new ReviewError(message);
}

function object(value: unknown, keys: string[]) {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((k) => Object.hasOwn(value, k))
  );
}
const text = (v: unknown) => typeof v === "string" && !!v.trim();
const date = (v: string) => typeof v === "string" && validDay(v, "9999-12-31");
const instant = (v: string) =>
  typeof v === "string" && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
function ranges(t: Targets) {
  for (const n of nutrients) {
    const r = t[n];
    check(
      object(r, ["min", "max"]) &&
        Number.isSafeInteger(r.min) &&
        r.min > 0 &&
        Number.isSafeInteger(r.max) &&
        r.max >= r.min,
      `Check ${labels[n]}. Use positive whole numbers with min no greater than max.`,
    );
  }
}
export function checkTicket(t: Ticket, today: string) {
  check(
    object(t, [
      "kind",
      "startDate",
      "endDate",
      "adherence",
      "exerciseId",
      "profile",
      "exportId",
      "generation",
      "revision",
      "createdAt",
    ]),
  );
  check(
    date(t.startDate) && date(t.endDate) && t.startDate <= t.endDate && t.endDate <= today,
    "Choose a valid period ending today or earlier.",
  );
  check(
    typeof t.kind === "string" &&
      Object.hasOwn(reviews, t.kind) &&
      adherenceOptions.includes(t.adherence) &&
      typeof t.profile === "string" &&
      t.profile.length <= 500,
  );
  check(
    t.kind === "Exercise plateau" ? text(t.exerciseId) : t.exerciseId === null,
    "Choose an exercise for the plateau check.",
  );
  check(
    text(t.generation) &&
      text(t.exportId) &&
      instant(t.createdAt) &&
      Number.isSafeInteger(t.revision) &&
      t.revision > 0,
  );
}

function validateReply(r: Reply, t: Ticket, before: Targets, evidence: Evidence) {
  check(
    object(r, [
      "formatVersion",
      "exportId",
      "startDate",
      "endDate",
      ...nutrients,
      "recommendation",
      "reason",
      "trainingAdvice",
      "evidence",
      "nextReviewDays",
    ]),
    "Use exactly the fields in the reply format. Paste only the JSON object.",
  );
  check(r.formatVersion === 1, "Unsupported review format version.");
  check(
    r.exportId === t.exportId && r.startDate === t.startDate && r.endDate === t.endDate,
    "This reply does not match the current export ID and dates. Check the latest preview.",
  );
  ranges(r);
  const different = nutrients.some((n) => changed(before, r, n));
  check(
    r.recommendation === (different ? "change" : "maintain"),
    "The recommendation must agree with the proposed ranges.",
  );
  check(text(r.reason) && text(r.trainingAdvice), "Include a reason and training advice.");
  check(
    Number.isSafeInteger(r.nextReviewDays) && r.nextReviewDays >= 1 && r.nextReviewDays <= 365,
    "Next review must be 1–365 whole days away.",
  );
  check(
    Array.isArray(r.evidence) &&
      r.evidence.length &&
      new Set(r.evidence).size === r.evidence.length &&
      r.evidence.every((id) => text(id) && Object.hasOwn(evidence, id)),
    "Cite at least one evidence ID from this export, without duplicates.",
  );
}
export function parseReply(source: string, t: Ticket, before: Targets, evidence: Evidence): Reply {
  let r: Reply;
  try {
    r = JSON.parse(source);
  } catch {
    throw new ReviewError("Paste one valid JSON object without markdown or surrounding text.");
  }
  validateReply(r, t, before, evidence);
  return r;
}
export function validCoaching(value: unknown): boolean {
  try {
    const c = value as Coaching;
    check(
      object(c, c.pending === undefined ? ["history"] : ["history", "pending"]) &&
        Array.isArray(c.history),
    );
    let targets = baselineTargets;
    const ids = new Set<string>();
    for (const a of c.history) {
      const keys = [
        "request",
        "before",
        "reply",
        "evidence",
        "limitedCoverage",
        "savedAt",
        "savedDay",
      ];
      if (a.decision !== undefined) keys.push("decision");
      check(
        object(a, keys) &&
          typeof a.limitedCoverage === "boolean" &&
          date(a.savedDay) &&
          instant(a.savedAt),
      );
      checkTicket(a.request, "9999-12-31");
      check(!ids.has(a.request.exportId));
      ids.add(a.request.exportId);
      check(object(a.before, [...nutrients]));
      ranges(a.before);
      check(nutrients.every((n) => !changed(a.before, targets, n)));
      check(
        object(a.evidence, a.reply.evidence) &&
          Object.entries(a.evidence).every(
            ([id, v]) => /^(coverage|M\d+|W\d+(-S\d+)?)$/.test(id) && text(v),
          ),
      );
      validateReply(a.reply, a.request, a.before, a.evidence);
      if (a.decision !== undefined) {
        const d = a.decision;
        check(
          object(d, ["accepted", "effectiveDay", "decidedAt"]) &&
            date(d.effectiveDay) &&
            instant(d.decidedAt) &&
            Array.isArray(d.accepted) &&
            new Set(d.accepted).size === d.accepted.length &&
            d.accepted.every((n) => nutrients.includes(n) && changed(a.before, a.reply, n)),
        );
      }
      check(date(nextReview(a)));
      targets = afterDecision(a);
    }
    if (c.pending) {
      checkTicket(c.pending, "9999-12-31");
      check(!ids.has(c.pending.exportId));
    } else check(c.pending === undefined);
    return true;
  } catch {
    return false;
  }
}
