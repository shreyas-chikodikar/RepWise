import add from "@material-symbols/svg-400/rounded/add.svg";
import check from "@material-symbols/svg-400/rounded/check.svg";
import trend from "@material-symbols/svg-400/rounded/trending_up.svg";
import { useId } from "react";
import { Card, Icon } from "../../shared/Actions";
import { type HomeModel, localDay, type Reading, trendPoints, weekOf } from "./model";

const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "long" });

export function Attendance({
  today,
  completedDays,
  weeklyGoal,
}: Pick<HomeModel, "completedDays" | "weeklyGoal"> & { today: Date }) {
  const days = weekOf(today);
  const thisWeek = days.map(localDay);
  const count = completedDays.filter((day) => thisWeek.includes(day)).length;
  return (
    <Card className="home-card">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <h2 className="text-title">This week</h2>
        <p className="tabular-nums text-right">
          {count} of {weeklyGoal}
          <span className="sr-only"> workouts</span>
          {count === 2 && weeklyGoal === 3 && (
            <span className="ml-2 text-label text-muted">Minimum met</span>
          )}
        </p>
      </div>
      <ol className="week-strip mt-3 grid grid-cols-7">
        {days.map((date) => {
          const key = localDay(date);
          const isToday = key === localDay(today);
          const done = completedDays.includes(key);
          const label = weekday.format(date);
          return (
            <li
              key={key}
              aria-current={isToday ? "date" : undefined}
              className="grid justify-items-center gap-2"
            >
              <span className="sr-only">
                {label}
                {isToday ? ", today" : ""}, {done ? "workout completed" : "no workout recorded"}
              </span>
              <span
                aria-hidden="true"
                className={isToday ? "text-label font-bold text-aqua" : "text-label text-muted"}
              >
                {label.charAt(0)}
              </span>
              <span
                aria-hidden="true"
                className={`grid size-5 place-items-center rounded-full ${done ? "bg-aqua text-on-aqua" : isToday ? "border-2 border-aqua" : "border border-outline"} ${isToday && done ? "outline-2 outline-offset-2 outline-aqua" : ""}`}
              >
                {done && <Icon src={check} size={17} />}
              </span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function WeightChart({ weights }: { weights: readonly Reading[] }) {
  const id = useId();
  const points = trendPoints(weights);
  const first = weights[0];
  const last = weights.at(-1);
  const end = points.at(-1);
  if (!first || !last || !end) return null;
  // Horizontal tangents at the readings keep the curve inside measured values.
  const path = points
    .map(({ x, y }, i) => {
      const previous = points[i - 1];
      if (!previous) return `M${x} ${y}`;
      const mid = (x + previous.x) / 2;
      return `C${mid} ${previous.y} ${mid} ${y} ${x} ${y}`;
    })
    .join(" ");
  return (
    <svg
      role="img"
      className="weight-chart mt-1 h-12 w-full text-aqua"
      viewBox="0 0 300 52"
      preserveAspectRatio="none"
    >
      <title>{`Weight trend over ${weights.length} readings, from ${first.kg} kg on ${first.day} to ${last.kg} kg on ${last.day}`}</title>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="currentColor" stopOpacity="0.22" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${path} V52 H4 Z`} fill={`url(#${id})`} />
      <path
        d={path}
        stroke="currentColor"
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d={`M${end.x} ${end.y}h0`}
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth={6}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function BodyWeight({ weights, onLog }: { weights: readonly Reading[]; onLog: () => void }) {
  const latest = weights.at(-1);
  return (
    <Card className="home-card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-title">Body weight</h2>
          {latest && (
            <p className="mt-1 font-display text-value font-extrabold tracking-tight tabular-nums">
              {latest.kg.toFixed(1)} kg
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onLog}
          aria-label="Log body weight"
          className="group -my-1 inline-flex items-center rounded-control"
        >
          <span className="flex items-center gap-1 rounded-xl bg-raised px-3 py-2 font-medium group-hover:text-aqua">
            <Icon src={add} size={18} />
            Log
          </span>
        </button>
      </div>
      {weights.length >= 3 ? (
        <WeightChart weights={weights} />
      ) : (
        <p className="mt-3 text-muted">
          {latest
            ? "Add readings on three different days to see a trend."
            : "Log your first weigh-in to start tracking changes."}
        </p>
      )}
    </Card>
  );
}

export function RecentProgress({ progress }: { progress: NonNullable<HomeModel["progress"]> }) {
  const change = progress.latestReps - progress.previousReps;
  return (
    <Card className="home-card progress-summary">
      <h2 className="text-title">Recent progress</h2>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">{progress.exercise}</p>
        <span className="flex items-center gap-1 font-semibold text-aqua">
          {change > 0 && <Icon src={trend} size={20} />}
          {change > 0 ? "+" : ""}
          {change} {Math.abs(change) === 1 ? "rep" : "reps"}
        </span>
      </div>
      <p className="mt-1 text-label text-muted">
        {progress.latestReps} reps at {progress.load} · {progress.previousReps} last session
      </p>
    </Card>
  );
}
