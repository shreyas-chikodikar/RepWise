import { expect, test } from "vitest";
import { examples } from "../../dev/homeExamples";
import { emptyHome, localDay, slots, trendPoints, updateHome, weekOf, workouts } from "./model";

test("the four slots keep programme order and working set totals", () => {
  expect(slots).toEqual(["Upper A", "Lower A", "Upper B", "Lower B"]);
  expect(slots.map((id) => workouts[id].exercises)).toEqual([8, 6, 9, 7]);
  expect(slots.map((id) => workouts[id].sets)).toEqual([18, 15, 20, 18]);
  expect(slots.reduce((sum, id) => sum + workouts[id].sets, 0)).toBe(71);
});

test.each(slots)("selection, start and discard stay separate for %s", (slot) => {
  expect(updateHome(emptyHome, { type: "start" })).toBe(emptyHome);
  const ready = updateHome(emptyHome, { type: "choose", slot });
  expect(ready.session).toEqual({ state: "ready", slot });
  const active = updateHome(ready, { type: "start" });
  expect(active.session).toEqual({
    state: "active",
    slot,
    completed: 0,
    exercise: workouts[slot].first,
  });
  expect(updateHome(active, { type: "choose", slot: "Upper A" })).toBe(active);
  expect(updateHome(active, { type: "start" })).toBe(active);
  expect(updateHome(active, { type: "discard" })).toEqual(ready);
  expect(ready.weights).toHaveLength(0);
  expect(ready.completedDays).toHaveLength(0);
  expect(ready.progress).toBeNull();
});

test("local weeks run Monday to Sunday across the year boundary", () => {
  const dates = weekOf(new Date(2027, 0, 3, 0, 1)).map(localDay);
  expect(dates).toHaveLength(7);
  expect(dates[0]).toBe("2026-12-28");
  expect(dates[6]).toBe("2027-01-03");
  expect(localDay(weekOf(new Date(2027, 0, 4))[0] ?? new Date(0))).toBe("2027-01-04");
});

test("fixtures never count future weekdays or leak into a first visit", () => {
  const monday = new Date(2026, 11, 7);
  expect(examples.ready(monday).completedDays).toEqual(["2026-12-07"]);
  expect(examples.active(new Date(2026, 11, 12)).completedDays).toEqual([
    "2026-12-07",
    "2026-12-09",
  ]);
  expect(examples.first(monday)).toEqual(emptyHome);
});

test("a correction replaces today's value, and sparse data cannot produce a trend", () => {
  const day = "2026-12-12";
  const initial = updateHome(emptyHome, { type: "weigh", reading: { day, kg: 70 } });
  const corrected = updateHome(initial, { type: "weigh", reading: { day, kg: 70.5 } });
  expect(corrected.weights).toEqual([{ day, kg: 70.5 }]);
  expect(initial.weights[0]?.kg).toBe(70);
  expect(trendPoints([...corrected.weights, { day: "2026-12-13", kg: 71 }])).toEqual([]);
  for (const kg of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    expect(updateHome(corrected, { type: "weigh", reading: { day, kg } })).toBe(corrected);
  }
});

test("a flat trend stays centred and unequal date gaps retain their proportions", () => {
  const readings = ["2026-12-01", "2026-12-02", "2026-12-05"].map((day) => ({ day, kg: 70 }));
  expect(trendPoints(readings)).toEqual([
    { x: 4, y: 26 },
    { x: 77, y: 26 },
    { x: 296, y: 26 },
  ]);
});
