import { daysBetween } from "./body";
import { localDay } from "./dates";
import { initialLog, type WorkoutLog } from "./log";

export interface Preferences {
  weeklyGoal: number;
  focusByDefault?: boolean;
  skipCheckIn?: boolean;
  reminderDays?: 0 | 7 | 30;
}

export function validPreferences(p: Preferences) {
  return (
    Number.isInteger(p.weeklyGoal) &&
    p.weeklyGoal >= 1 &&
    p.weeklyGoal <= 7 &&
    (p.focusByDefault === undefined || typeof p.focusByDefault === "boolean") &&
    (p.skipCheckIn === undefined || typeof p.skipCheckIn === "boolean") &&
    (p.reminderDays === undefined || [0, 7, 30].includes(p.reminderDays))
  );
}

export function newLog(p: Preferences): WorkoutLog {
  return {
    ...initialLog,
    phase: p.skipCheckIn ? "skipped" : "asking",
    ...(p.focusByDefault && { layout: { focus: true } }),
  };
}

export function reminderDue(p: Preferences & { backupDay?: string }, today: Date) {
  const interval = p.reminderDays ?? 7;
  return interval > 0 && (!p.backupDay || daysBetween(p.backupDay, localDay(today)) >= interval);
}
