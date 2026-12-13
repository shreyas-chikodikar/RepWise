import { baseline, type Slot, summaries, type Workouts } from "../../domain/programme";
export { slots, type Slot } from "../../domain/programme";
export const workouts = summaries(baseline);

export interface Reading {
  day: string;
  kg: number;
}

export interface HomeModel {
  workouts: Workouts;
  session:
    | { state: "first" }
    | { state: "custom"; completed: number; exercises: number; sets: number; exercise: string }
    | { state: "ready"; slot: Slot }
    | { state: "active"; slot: Slot; completed: number; exercise: string };
  latest?: { name: string; day: string; partial: boolean; completed: number; note?: string };
  completedDays: readonly string[];
  weeklyGoal: number;
  weights: readonly Reading[];
  progress: { exercise: string; previousReps: number; latestReps: number; load: string } | null;
}

export const emptyHome: HomeModel = {
  workouts,
  session: { state: "first" },
  completedDays: [],
  weeklyGoal: 3,
  weights: [],
  progress: null,
};

export type HomeAction =
  | { type: "choose"; slot: Slot }
  | { type: "start" }
  | { type: "discard" }
  | { type: "weigh"; reading: Reading }
  | { type: "preview"; model: HomeModel };

export function updateHome(model: HomeModel, action: HomeAction): HomeModel {
  const { session } = model;
  switch (action.type) {
    case "choose":
      return session.state === "active"
        ? model
        : { ...model, session: { state: "ready", slot: action.slot } };
    case "start":
      if (session.state !== "ready") return model;
      return {
        ...model,
        session: {
          state: "active",
          slot: session.slot,
          completed: 0,
          exercise: model.workouts[session.slot].first,
        },
      };
    case "discard":
      return session.state === "active"
        ? { ...model, session: { state: "ready", slot: session.slot } }
        : model;
    case "weigh": {
      const { day, kg } = action.reading;
      if (!Number.isFinite(kg) || kg <= 0) return model;
      // One preview point per calendar day. Never count a correction as another day.
      const weights = [...model.weights.filter((w) => w.day !== day), action.reading].sort((a, b) =>
        a.day.localeCompare(b.day),
      );
      return { ...model, weights };
    }
    case "preview":
      return action.model;
  }
}

export function localDay(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function offsetDay(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);
}

export function weekOf(date: Date) {
  const mondayOffset = (date.getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, index) => offsetDay(date, index - mondayOffset));
}

export function trendPoints(weights: readonly Reading[]) {
  if (weights.length < 3) return [];
  const values = weights.map((reading) => reading.kg);
  const high = Math.max(...values);
  const low = Math.min(...values);
  const span = Math.max(high - low, 0.5);
  const times = weights.map((reading) => Date.parse(reading.day));
  const start = times[0] ?? 0;
  const duration = (times.at(-1) ?? 0) - start;
  if (duration <= 0) return [];
  return weights.map(({ kg }, index) => ({
    x: 4 + (292 * ((times[index] ?? start) - start)) / duration,
    y: 26 + (((high + low) / 2 - kg) * 38) / span,
  }));
}

export type HomeExamples = Record<"first" | "ready" | "active", (today: Date) => HomeModel>;
