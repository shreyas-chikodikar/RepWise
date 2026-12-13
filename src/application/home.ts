import { type Repository, StaleData } from "../data/repository";
import { summarise, summaries } from "../domain/programme";
import type { HomeModel } from "../features/home/model";
import { storageHelp } from "./storage";
import { workout } from "../domain/workout";
import { initialLog } from "../domain/log";
import { emptyName } from "../domain/plan";

type Snapshot = Awaited<ReturnType<Repository["readHome"]>>;

export function projectHome({
  state,
  templates,
  active,
  weights,
  completedDays,
  latest,
}: Snapshot): HomeModel {
  const workouts = summaries(templates);
  let session: HomeModel["session"] = state.next
    ? { state: "ready", slot: state.next }
    : { state: "first" };
  if (active) {
    const { snapshot, completedWorkingSets } = active;
    const { current, total, skipped } = workout(
      snapshot,
      active.log ?? initialLog,
      completedWorkingSets,
    );
    const exercise =
      current?.exercise.name ?? (skipped ? "Remaining sets skipped" : "All planned sets logged");
    if (snapshot.slot === emptyName) {
      session = {
        state: "custom",
        completed: completedWorkingSets,
        exercise: total ? exercise : "Add your first exercise",
        exercises: snapshot.rows.length,
        sets: total,
      };
    } else {
      workouts[snapshot.slot] = { ...summarise(snapshot), sets: total };
      session = {
        state: "active",
        slot: snapshot.slot,
        exercise,
        completed: completedWorkingSets,
      };
    }
  }
  return {
    workouts,
    session,
    weeklyGoal: state.weeklyGoal,
    completedDays,
    weights: weights.map(({ day, kg }) => ({ day, kg })),
    latest: latest?.finishedAt
      ? {
          name: latest.snapshot.slot === emptyName ? "Custom workout" : latest.snapshot.slot,
          day: latest.day,
          partial: latest.status === "partial",
          completed: latest.completedWorkingSets,
          note: latest.note,
        }
      : undefined,
    progress: null,
  };
}

export async function loadHome(store: Repository) {
  try {
    const snapshot = await store.readHome();
    return { model: projectHome(snapshot), version: snapshot.state, active: snapshot.active };
  } catch {
    return null;
  }
}

export function selectionError(error: unknown) {
  return error instanceof StaleData
    ? error.message
    : `Couldn’t save your choice. ${storageHelp(error)}`;
}
