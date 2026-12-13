import { emptyName } from "../../domain/plan";
import type { Session } from "../../data/database";
import { type LoggedSet, unitNames } from "../../domain/log";
import { personalRecords, workingHistory } from "../../domain/review";
import { resultText, setLabel } from "../train/SetEntry";

interface Result {
  set: LoggedSet;
  day: string;
  sessionId: string;
}
function groupsFor(id: string, history: Session[]) {
  const groups = new Map<string, { label: string; results: Result[] }>();
  for (const { session, set, target, load, key } of workingHistory(history)) {
    if (set.exerciseId !== id) continue;
    const label = [
      set.machine?.name ?? "Unspecified equipment",
      session.snapshot.slot === emptyName ? "Custom workout" : session.snapshot.slot,
      `${target?.join("–")} ${unitNames[set.unit].toLowerCase()}`,
      load,
    ].join(" · ");
    const group = groups.get(key) ?? { label, results: [] };
    group.results.push({ set, day: session.day, sessionId: session.id });
    groups.set(key, group);
  }
  return groups;
}

function PerformanceGroup({ label, results }: { label: string; results: Result[] }) {
  const records = personalRecords(results);
  return (
    <section className="grid gap-2 rounded-control bg-canvas p-3">
      <h4 className="text-aqua">{label}</h4>
      <details>
        <summary className="min-h-touch cursor-pointer py-3 font-semibold">
          Personal records
        </summary>
        <ul className="grid gap-2 text-label">
          {Array.from(records, ([title, r]) => (
            <li key={title}>
              {title} ·{" "}
              <strong>
                {r.value} {r.unit}
              </strong>{" "}
              · {r.day}
            </li>
          ))}
        </ul>
      </details>
      <ul className="grid gap-2 text-label">
        {results.map(({ set, sessionId, day }) => (
          <li key={[sessionId, set.rowId, set.number].join("/")}>
            <span className="text-muted">
              {day} · {setLabel(set)}
            </span>
            <p>{resultText(set)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
export function Performance({ id, history }: { id: string; history: Session[] }) {
  const groups = groupsFor(id, history);
  return (
    <section className="grid gap-2">
      <h3 className="text-title">Performance history</h3>
      {groups.size === 0 ? (
        <p className="text-muted">No saved working sets yet.</p>
      ) : (
        Array.from(groups, ([key, group]) => <PerformanceGroup key={key} {...group} />)
      )}
    </section>
  );
}
