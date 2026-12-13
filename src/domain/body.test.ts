import { expect, test } from "vitest";
import { bodySummary, parseKg, changeLabel, validDay } from "./body";
import { localDay, offsetDay } from "./dates";

const today = new Date(2026, 11, 13, 0, 15);
const row = (ago: number, kg = 71) => ({ day: localDay(offsetDay(today, -ago)), kg });

test("valid calendar dates and positive decimal kg round-trip without accepting malformed entries", () => {
  expect(validDay("2024-02-29", "2026-12-13")).toBe(true);
  for (const day of ["2026-02-29", "2026-12-14", "2026-9-06", "", "not-a-date"])
    expect(validDay(day, "2026-12-13")).toBe(false);
  expect(parseKg(" 70,125 ")).toBe(70.125);
  expect(parseKg("71.5")).toBe(71.5);
  for (const value of ["", "0", "-1", "100.0001", "10,", "0x20", "1e2", "Infinity", "NaN", "1,2.3"])
    expect(parseKg(value)).toBeUndefined();
});

test("isolated observations give dated change and no inferred weekly or monthly rate", () => {
  const weights = [
    { day: "2026-12-12", kg: 71.7 },
    { day: "2026-11-05", kg: 71 },
  ];
  const report = bodySummary(weights, today, "90 days");
  expect(report.chart).toEqual([weights[1], weights[0]]);
  expect(report.recentChange?.days).toBe(37);
  expect(changeLabel(report.recentChange?.delta ?? 0)).toBe("+0.7 kg");
  expect(report.current).toMatchObject({ count: 1, mean: undefined });
  expect(report.previous.count).toBe(0);
  expect(report.weeklyChange).toBeUndefined();
  expect(report.monthlyChange).toBeUndefined();
  expect(bodySummary([], today, "7 days").recentChange).toBeUndefined();
});

test("inclusive local ranges respect gaps, exclude future readings and use observed monthly endpoints", () => {
  const rows = [-1, 1, 6, 7, 29, 30, 89, 90].map((i) => row(i, 60 + i));
  const report = bodySummary(rows, today, "30 days");
  expect(report.latest).toEqual(row(1, 61));
  expect(report.chart).toHaveLength(4);
  expect(report.monthlyChange).toMatchObject({ days: 28, delta: -28 });
  expect(bodySummary(rows, today, "7 days").chart).toHaveLength(2);
  expect(bodySummary(rows, today, "90 days").chart.map((r) => r.day)).toEqual(
    [89, 30, 29, 7, 6, 1].map((i) => row(i).day),
  );
  expect(changeLabel(-0.00001)).toBe("0.0 kg");
});

test("each rolling week needs three mornings, no imputation and no overlap", () => {
  const rows = [
    row(0, 68),
    row(1, 69),
    row(6, 70),
    row(7, 71),
    row(9, 72),
    row(13, 73),
    row(14, 80),
  ];
  const report = bodySummary(rows, today, "7 days");
  expect(report.current).toMatchObject({ count: 3, mean: 69 });
  expect(report.previous).toMatchObject({ count: 3, mean: 72 });
  expect(report.weeklyChange).toBe(-3);
  expect(bodySummary(rows.slice(1), today, "30 days").weeklyChange).toBeUndefined();
  expect(bodySummary(rows.slice(0, 5), today, "30 days").weeklyChange).toBeUndefined();
});
