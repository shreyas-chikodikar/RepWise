import type { Coaching } from "../domain/coaching";
import type { Preferences } from "../domain/preferences";
import type { Reading } from "../domain/body";
import type { Library } from "../domain/library";
import type { WorkoutLog } from "../domain/log";
import Dexie, { type Table } from "dexie";
import type { Changes, Plan } from "../domain/plan";
import { databaseName } from "../offline/protocol";
import { baseline, type Slot, slots, summarise, type Template } from "../domain/programme";

export interface Version {
  generation: string;
  revision: number;
}

export interface Control extends Version, Preferences {
  id: "local";
  next: Slot | null;
  openSessionId: string | null;
  backupDay?: string;
  coaching?: Coaching;
  library?: Library;
  changedAt: string;
}

export interface Session {
  id: string;
  day: string;
  zone: string;
  status: "draft" | "complete" | "partial";
  source: "template" | "empty";
  snapshot: Plan;
  changes: Changes;
  currentRowId: string | null;
  completedWorkingSets: number;
  log?: WorkoutLog;
  repeatedFrom?: string;
  finishedAt?: string;
  note?: string;
  nextAfterSave?: Slot | null;
  revision: number;
  changedAt: string;
}

export interface Measurement extends Reading {
  revision: number;
  changedAt: string;
}

// Version 1 contains the rotation and the immutable programme. Version 2
// introduces dataset identity and the single open-session pointer.
export const rotationSchema = {
  control: "id",
  templates: "[slot+revision]",
};
export class RepWiseDatabase extends Dexie {
  declare control: Table<Control, "local">;
  declare templates: Table<Template, [Slot, number]>;
  declare sessions: Table<Session, string>;
  declare measurements: Table<Measurement, string>;

  constructor(name = databaseName) {
    super(name);
    this.version(1).stores(rotationSchema);
    this.version(2)
      .stores({
        sessions: "id,status,day,[snapshot.slot+day]",
        measurements: "day",
      })
      .upgrade(async (tx) => {
        const table = tx.table<Control, "local">("control");
        const state = await table.get("local");
        if (!state) throw new Error("Missing rotation during upgrade");
        if (
          !Number.isSafeInteger(state.revision) ||
          state.revision < 0 ||
          (state.next !== null && !slots.includes(state.next))
        )
          throw new Error("Invalid rotation during upgrade");
        const templates = await tx.table<Template>("templates").toArray();
        for (const template of templates) summarise(template);
        if (slots.some((slot) => !templates.some((t) => t.slot === slot && t.revision === 1)))
          throw new Error("Missing baseline during upgrade");
        await table.update("local", { generation: crypto.randomUUID(), openSessionId: null });
      });

    this.version(3)
      .stores({ sessions: "id,status,day,[snapshot.slot+day],source" })
      .upgrade((tx) =>
        tx.table("sessions").toCollection().modify({ source: "template", changes: {} }),
      );

    this.on("populate", async (tx) => {
      await tx.table<Control>("control").add(freshControl());
      await tx.table<Template>("templates").bulkAdd([...baseline]);
    });
  }
}

export function freshControl(): Control {
  return {
    id: "local",
    generation: crypto.randomUUID(),
    revision: 0,
    next: null,
    openSessionId: null,
    weeklyGoal: 3,
    changedAt: new Date().toISOString(),
  };
}
