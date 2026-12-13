import {
  emptyHome,
  type HomeExamples,
  type HomeModel,
  localDay,
  offsetDay,
  weekOf,
} from "../features/home/model";

// Synthetic preview data only. This module is imported only by the development entry.
function ready(today: Date): HomeModel {
  const week = weekOf(today);
  const daily = [
    71.6, 71.7, 71.65, 71.8, 71.82, 71.77, 71.93, 71.88, 72, 72.06, 72.02, 72.14, 72.25, 72.19,
    72.32, 72.34, 72.45, 72.4,
  ];
  return {
    ...emptyHome,
    session: { state: "ready", slot: "Upper B" },
    weeklyGoal: 3,
    completedDays: week
      .filter((date, i) => (i === 0 || i === 2) && localDay(date) <= localDay(today))
      .map(localDay),
    weights: daily.map((kg, index) => ({
      kg,
      day: localDay(offsetDay(today, index - daily.length + 1)),
    })),
    progress: {
      exercise: "Incline DB press",
      previousReps: 25,
      latestReps: 27,
      load: "16 kg per hand",
    },
  };
}

export const examples: HomeExamples = {
  first: () => emptyHome,
  ready,
  active: (today) => ({
    ...ready(today),
    session: { state: "active", slot: "Upper B", completed: 2, exercise: "Incline DB press" },
  }),
};
