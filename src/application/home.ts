import { type Repository, StaleData } from "../data/repository";
import { summarise, summaries } from "../domain/programme";
import type { HomeModel } from "../features/home/model";
import { storageHelp } from "./storage";
import { emptyName, setCount } from "../domain/plan";

type Snapshot = Awaited<ReturnType<Repository["readHome"]>>;

export function projectHome({
  state,
  templates,
  active,
  weights,
  completedDays,
}: Snapshot): HomeModel {
  const workouts = summaries(templates);
  let session: HomeModel["session"] = state.next
    ? { state: "ready", slot: state.next }
    : { state: "first" };
  if (active) {
    const { snapshot, currentRowId, completedWorkingSets } = active;
    const current = snapshot.rows.find((row) => row.id === currentRowId)?.choices[0];
    if (snapshot.slot === emptyName) {
      session = {
        state: "custom",
        exercise: current?.name ?? "Add your first exercise",
        exercises: snapshot.rows.length,
        sets: setCount(snapshot.rows),
      };
    } else {
      if (!current) throw new Error("Missing draft exercise");
      workouts[snapshot.slot] = summarise(snapshot);
      session = {
        state: "active",
        slot: snapshot.slot,
        exercise: current.name,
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
