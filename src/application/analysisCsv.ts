import type { Repository } from "../data/repository";
import { savedLoad, targetFor } from "../domain/review";
import { exerciseName } from "../domain/workout";
import { emptyName } from "../domain/plan";
import { localDay } from "../domain/dates";
import { download } from "./storage";

type Records = Awaited<ReturnType<Repository["snapshot"]>>["records"];
type Cell = string | number | undefined;
function line(...cells: Cell[]) {
  return cells
    .map((cell) => {
      let value = String(cell ?? "");
      // Treat free text as text even when a spreadsheet would run it as a formula.
      if (typeof cell === "string" && /^[\s\p{Cc}]*[=+@-]/u.test(cell)) value = `'${cell}`;
      return `"${value.replaceAll('"', '""')}"`;
    })
    .join(",");
}
export function analysisCsv(records: Records, kind: "sets" | "weight") {
  if (kind === "weight")
    return [
      line("local_date", "weight_kg", "note"),
      ...records.measurements.map((m) => line(m.day, m.kg, m.note)),
    ].join("\r\n");
  const lines = [
    line(
      "local_date",
      "time_zone",
      "session_id",
      "status",
      "workout",
      "template_revision",
      "row_id",
      "exercise_id",
      "exercise",
      "machine_id",
      "machine",
      "order_logged",
      "set_number",
      "set_type",
      "load_type",
      "kg",
      "assistance_kg",
      "unit",
      "amount_or_left",
      "right",
      "rir",
      "target_min",
      "target_max",
      "saved_at",
      "workout_note",
    ),
  ];
  for (const s of records.sessions
    .filter((s) => s.status !== "draft")
    .sort((a, b) => a.day.localeCompare(b.day))) {
    s.log?.sets.forEach((set, index) => {
      const row = s.snapshot.rows.find((r) => r.id === set.rowId);
      const target = targetFor(s.snapshot, set);
      lines.push(
        line(
          s.day,
          s.zone,
          s.id,
          s.status,
          s.snapshot.slot === emptyName ? "Custom workout" : s.snapshot.slot,
          s.snapshot.revision,
          set.rowId,
          set.exerciseId,
          row ? exerciseName(row, set.exerciseId) : undefined,
          set.machine?.id,
          set.machine?.name,
          index + 1,
          set.number,
          set.warmup ? "warm-up" : set.extra ? "extra" : "working",
          savedLoad(set),
          set.assistanceKg === undefined ? set.kg : undefined,
          set.assistanceKg,
          set.unit,
          set.amount,
          set.right,
          set.rir,
          target?.[0],
          target?.[1],
          set.savedAt,
          s.note,
        ),
      );
    });
  }
  return lines.join("\r\n");
}
export async function downloadCsv(store: Repository, kind: "sets" | "weight") {
  const { records } = await store.snapshot();
  download(
    `\ufeff${analysisCsv(records, kind)}`,
    "text/csv;charset=utf-8",
    `RepWise-${kind}-${localDay(new Date())}.csv`,
  );
}
