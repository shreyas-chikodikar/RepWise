import left from "@material-symbols/svg-400/rounded/chevron_left.svg";
import right from "@material-symbols/svg-400/rounded/chevron_right.svg";
import { IconButton } from "../../shared/Actions";
import { localDay } from "../home/model";

const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" });
const fullDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
});
const weekdays = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

export function Calendar({
  month,
  days,
  selected,
  move,
  select,
}: {
  month: string;
  days: Map<string, number>;
  selected: string;
  move: (month: string) => void;
  select: (day: string) => void;
}) {
  const first = new Date(`${month}-01T12:00`);
  const today = localDay(new Date());
  const offset = (first.getDay() + 6) % 7;
  const dates = Array.from(
    { length: new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate() },
    (_, i) => new Date(first.getFullYear(), first.getMonth(), i + 1, 12),
  );
  function shift(by: number) {
    const next = new Date(first);
    next.setMonth(first.getMonth() + by);
    move(localDay(next).slice(0, 7));
  }
  function dayButton(date: Date, compact: boolean) {
    const key = localDay(date);
    const count = days.get(key);
    if (!count) return null;
    return (
      <button
        type="button"
        key={key}
        aria-label={`${fullDate.format(date)}, ${count} ${count === 1 ? "workout" : "workouts"}`}
        aria-pressed={selected === key}
        onClick={() => select(selected === key ? "" : key)}
        className={`rounded-full font-bold text-aqua hover:bg-raised aria-pressed:bg-aqua aria-pressed:text-on-aqua ${compact ? "bg-selected px-3" : "hidden h-touch w-full items-center justify-center @min-[21rem]:inline-flex"}`}
      >
        {compact ? (
          fullDate.format(date)
        ) : (
          <span className="grid size-9 place-items-center rounded-full border-2 border-current">
            {date.getDate()}
          </span>
        )}
      </button>
    );
  }
  return (
    <section aria-label="Workout calendar" className="rounded-card bg-surface px-2 pb-3 pt-2">
      <div className="flex items-center justify-between gap-1">
        <IconButton
          label="Previous month"
          icon={left}
          onClick={() => shift(-1)}
          disabled={month === "1000-01"}
        />
        <h2 aria-live="polite" className="text-center text-title">
          {monthName.format(first)}
        </h2>
        <IconButton
          label="Next month"
          icon={right}
          onClick={() => shift(1)}
          disabled={month === "9999-12"}
        />
      </div>
      <div className="@container">
        <div className="grid grid-cols-7 items-center text-center tabular-nums">
          {weekdays.map((d) => (
            <span key={d} className="py-2 text-label font-medium text-muted" aria-hidden="true">
              {d}
            </span>
          ))}
          {dates.map((date, i) => {
            const key = localDay(date);
            const saved = days.has(key);
            return (
              <div
                key={key}
                style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
                className="grid min-h-9 place-items-center @min-[21rem]:min-h-touch"
              >
                {dayButton(date, false)}
                <span
                  aria-hidden="true"
                  className={`${saved ? "font-bold text-aqua underline underline-offset-4 @min-[21rem]:hidden" : "text-muted"} ${today === key ? "font-bold text-ink" : ""}`}
                >
                  {date.getDate()}
                </span>
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap justify-center gap-2 @min-[21rem]:hidden">
          {dates.map((d) => dayButton(d, true))}
        </div>
      </div>
    </section>
  );
}
