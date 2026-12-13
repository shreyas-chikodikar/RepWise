import expand from "@material-symbols/svg-400/rounded/keyboard_arrow_down.svg";
import { useState } from "react";
import { Link } from "react-router";
import { unitNames } from "../../domain/log";
import { emptyName, effort } from "../../domain/plan";
import { amount, weight, type Trend } from "../../domain/progression";
import { difference, savedLoad } from "../../domain/review";
import { Button, Card, Icon } from "../../shared/Actions";
import { resultText, setLabel } from "../train/SetEntry";

function Trace({ trend }: { trend: Trend }) {
  const { first, exposures } = trend;
  const values: number[] = [];
  for (const e of exposures.slice(0, 8)) {
    const match = e.sets.find((s) => s.number === first.number);
    if (!match || weight(match) !== weight(first)) break;
    values.unshift(amount(match));
  }
  if (values.length < 2) return null;
  const high = Math.max(...values);
  const low = Math.min(...values);
  const points = values.map((v, i) => [
    4 + (104 * i) / (values.length - 1),
    high === low ? 17 : 29 - ((v - low) * 24) / (high - low),
  ]);
  const unit = first.unit.startsWith("seconds") ? "seconds" : "reps";
  const description = `${setLabel(first)} · ${unit} at the same load, oldest first · ${values.join(", ")}`;
  return (
    <svg
      role="img"
      aria-label={description}
      viewBox="0 0 112 34"
      className="h-9 w-24 max-w-full text-aqua"
    >
      <title>{description}</title>
      <polyline
        points={points.map((p) => p.join(",")).join(" ")}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {points.map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="3" fill="currentColor" />
      ))}
    </svg>
  );
}

function Series({ trend }: { trend: Trend }) {
  const { name, latest, first, target, prior, previous, records, pattern, exposures } = trend;
  const slot = latest.session.snapshot.slot;
  const load = savedLoad(first);
  const unit = unitNames[first.unit].toLowerCase();
  const label = [
    slot === emptyName ? "Custom workout" : slot,
    first.machine?.name ?? "Unspecified equipment",
    load === "total" ? "total load" : load,
    `${target.join("–")} ${unit}`,
  ].join(" · ");
  return (
    <details className="group">
      <summary className="flex min-h-touch cursor-pointer list-none items-center gap-2 rounded-control py-3">
        <span className="min-w-0 flex-1">
          <span className="block font-bold">{name}</span>
          <span className="mt-1 block text-label text-muted">{label}</span>
          <span className="mt-2 flex flex-wrap items-center justify-between gap-x-2">
            <span className="font-semibold text-aqua">
              {previous
                ? `${setLabel(first)} · ${difference(first, previous)}`
                : "First observation"}
            </span>
            <Trace trend={trend} />
          </span>
          {trend.comparison && (
            <span className="block text-label text-aqua">{trend.comparison}</span>
          )}
          {pattern && (
            <span className="block text-label font-medium text-warning">
              {
                {
                  decline: "Repeated decline",
                  dip: "One lower result",
                  minimum: "Below range twice",
                  plateau: "Possible plateau",
                }[pattern.kind]
              }
            </span>
          )}
        </span>
        <span className="grid text-muted group-open:rotate-180">
          <Icon src={expand} />
        </span>
      </summary>
      <div className="mb-3 grid grid-cols-1 gap-3 rounded-control bg-canvas p-3">
        <div>
          <h3>Latest · {latest.session.day}</h3>
          <p className="mt-1 text-label text-muted">
            Plan · {latest.row.sets} × {target.join("–")} {unit} · RIR {effort(latest.row)}
          </p>
          {latest.session.status === "partial" && (
            <p className="text-label text-muted">Partial workout</p>
          )}
          <ul className="mt-2 grid gap-1 text-label">
            {[...latest.sets]
              .sort((a, b) => a.number - b.number)
              .map((s) => (
                <li key={`${s.rowId}/${s.number}`}>
                  {setLabel(s)} · {resultText(s)}
                  {!s.rir && " · RIR missing"}
                </li>
              ))}
          </ul>
        </div>
        {prior && previous && (
          <p className="text-label text-muted">
            Previous · {prior.session.day} · {setLabel(previous)} · {resultText(previous)}
          </p>
        )}
        <div className="grid gap-1 border-t border-divider pt-3">
          <h3 className="text-aqua">Next time</h3>
          <p>{trend.guidance}</p>
          {pattern && <p className="text-label text-muted">{pattern.text}</p>}
        </div>
        <details>
          <summary className="min-h-touch cursor-pointer py-3 font-semibold text-aqua">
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
        <details>
          <summary className="min-h-touch cursor-pointer py-3 font-semibold text-aqua">
            Matched history · {exposures.length}
          </summary>
          <p className="text-label text-muted">
            Lines show up to eight consecutive results for the same set number and load, oldest
            first. Two-sided records and trends use the lower side.
          </p>
          <ul className="divide-y divide-divider">
            {exposures.map((e) => (
              <li key={e.session.id} className="py-2">
                <Link
                  to={`/history/${e.session.id}`}
                  className="inline-flex min-h-touch items-center font-semibold text-aqua underline"
                >
                  {e.session.day} · View workout
                </Link>
                {e.sets.map((s) => (
                  <p key={`${s.rowId}/${s.number}`} className="text-label">
                    {setLabel(s)} · {resultText(s)}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        </details>
      </div>
    </details>
  );
}

export function ExerciseProgress({ trends }: { trends: Trend[] }) {
  const [all, show] = useState(false);
  return (
    <Card className="grid grid-cols-1 gap-2">
      <h2 className="text-title">Exercise progress</h2>
      <p className="text-label text-muted">
        Latest results in this period. Comparisons and records include earlier matching workouts
        through each result date.
      </p>
      {!trends.length && <p>No individual working sets to compare.</p>}
      <div className="divide-y divide-divider">
        {(all ? trends : trends.slice(0, 4)).map((t) => (
          <Series key={t.key} trend={t} />
        ))}
      </div>
      {trends.length > 4 && (
        <Button variant="secondary" aria-expanded={all} onClick={() => show(!all)}>
          {all ? "Show fewer" : `Show all ${trends.length} histories`}
        </Button>
      )}
    </Card>
  );
}
