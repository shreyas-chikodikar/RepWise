import { localDay, offsetDay } from "./dates";

export interface Reading {
  day: string;
  kg: number;
  note?: string;
}

export function validDay(day: string, today: string) {
  const date = new Date(day);
  return (
    /^[1-9]\d{3}-\d{2}-\d{2}$/.test(day) &&
    day <= today &&
    Number.isFinite(date.getTime()) &&
    date.toISOString().startsWith(day)
  );
}

export function parseKg(input: string) {
  const value = input.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,3})?$/.test(value)) return;
  const [whole, fraction = ""] = value.split(".");
  const grams = Number(whole + fraction.padEnd(3, "0"));
  return grams > 0 && Number.isSafeInteger(grams) ? grams / 1000 : undefined;
}

const format = new Intl.NumberFormat("en-GB", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 3,
});
export function weightLabel(kg: number) {
  return `${format.format(kg)} kg`;
}

export function changeLabel(delta: number) {
  const rounded = Math.round(delta * 1000) / 1000;
  return `${rounded > 0 ? "+" : ""}${weightLabel(rounded || 0)}`;
}

const date = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
export function readingDate(day: string) {
  return date.format(new Date(day));
}

export function daysBetween(start: string, end: string) {
  return (Date.parse(end) - Date.parse(start)) / 86400000;
}

export function observedChange(readings: readonly Reading[]) {
  const first = readings[0];
  const last = readings.at(-1);
  if (!first || !last || first.day === last.day) return;
  return { first, last, days: daysBetween(first.day, last.day), delta: last.kg - first.kg };
}

export const periods = { "7 days": 7, "30 days": 30, "90 days": 90 } as const;

export function bodySummary(
  weights: readonly Reading[],
  today: Date,
  period: keyof typeof periods,
) {
  const day = (ago: number) => localDay(offsetDay(today, -ago));
  const end = day(0);
  const ordered = weights.filter((w) => w.day <= end).sort((a, b) => a.day.localeCompare(b.day));
  const start = day(periods[period] - 1);
  const chart = ordered.filter((w) => w.day >= start);
  const month = ordered.filter((w) => w.day >= day(29));
  function week(ago: number) {
    const from = day(ago + 6);
    const to = day(ago);
    const rows = month.filter((w) => w.day >= from && w.day <= to);
    const count = rows.length;
    const mean = count >= 3 ? rows.reduce((sum, w) => sum + w.kg, 0) / count : undefined;
    return { from, to, count, mean };
  }
  const current = week(0);
  const previous = week(7);
  return {
    start,
    end,
    chart,
    current,
    previous,
    weeklyChange:
      current.mean !== undefined && previous.mean !== undefined
        ? current.mean - previous.mean
        : undefined,
    monthCount: month.length,
    monthlyChange: observedChange(month),
    recentChange: observedChange(ordered.slice(-2)),
    latest: ordered.at(-1),
  };
}
