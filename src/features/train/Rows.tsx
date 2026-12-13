import type { ReactNode } from "react";
import { effort, prescription, setCount } from "../../domain/plan";
import type { Prescription } from "../../domain/programme";

export function Counts({ rows }: { rows: readonly Prescription[] }) {
  return (
    <p className="text-muted tabular-nums">
      {rows.length} {rows.length === 1 ? "exercise" : "exercises"} · {setCount(rows)} sets
    </p>
  );
}

export function PlanRow({
  row,
  children,
  details,
  omitted = false,
  changed = false,
}: {
  row: Prescription;
  children?: ReactNode;
  details?: ReactNode;
  omitted?: boolean;
  changed?: boolean;
}) {
  return (
    <li className={`min-w-0 px-4 py-1.5 ${changed ? "bg-selected" : "bg-surface"}`}>
      <div className="plan-row flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="font-sans text-base font-semibold tracking-normal">
            {row.choices[0]?.name}
          </h3>
          <p className="mt-1 text-label text-muted">
            {omitted ? "Omitted today" : `${prescription(row)} · RIR ${effort(row)}`}
            {row.optional ? " · Optional" : ""}
          </p>
          {details}
        </div>
        {children}
      </div>
    </li>
  );
}
export function Rows({ children }: { children: ReactNode }) {
  return (
    <ol className="divide-y divide-divider overflow-clip rounded-card border border-divider">
      {children}
    </ol>
  );
}
