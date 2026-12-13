import { Link } from "react-router";
import { TargetCard } from "../coaching/Targets";
import add from "@material-symbols/svg-400/rounded/add.svg";
import edit from "@material-symbols/svg-400/rounded/edit.svg";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { repository } from "../../data/repository";
import {
  bodySummary,
  changeLabel,
  daysBetween,
  periods,
  readingDate,
  weightLabel,
} from "../../domain/body";
import { Button, Card, Icon, IconButton } from "../../shared/Actions";
import { ErrorState, LoadingState } from "../../shared/Feedback";
import { Segments } from "../../shared/Fields";
import { useToday } from "../../shared/useToday";
import { useWeighIn } from "./WeighIn";

type Report = ReturnType<typeof bodySummary>;
type Data = Awaited<ReturnType<typeof repository.readMeasurements>>;
const ranges = Object.keys(periods) as (keyof typeof periods)[];
const countLabel = (count: number) => `${count} ${count === 1 ? "reading" : "readings"}`;

function Change({ change }: { change: NonNullable<Report["recentChange"]> }) {
  return (
    <p className="text-muted">
      <strong className="text-ink tabular-nums">{changeLabel(change.delta)}</strong> over{" "}
      {change.days} {change.days === 1 ? "day" : "days"}
      <br />
      <span className="text-label">
        {readingDate(change.first.day)} – {readingDate(change.last.day)}
      </span>
    </p>
  );
}

function Plot({ chart, start, end }: Report) {
  const values = chart.map((w) => w.kg);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = daysBetween(start, end);
  return (
    <figure className="mt-4">
      {chart.length ? (
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 text-label text-muted">
          <div className={high === low ? "self-center" : "flex flex-col justify-between"}>
            <span>{weightLabel(high)}</span>
            {high !== low && <span>{weightLabel(low)}</span>}
          </div>
          <svg role="img" className="my-3 h-32 w-full overflow-visible text-aqua">
            <title>
              {chart.map((row) => `${readingDate(row.day)}, ${weightLabel(row.kg)}`).join(". ")}
            </title>
            {[0, 50, 100].map((y) => (
              <line
                key={y}
                y1={`${y}%`}
                y2={`${y}%`}
                x2="100%"
                className="stroke-divider"
                strokeDasharray="4 4"
              />
            ))}
            {chart.map((w) => (
              <circle
                key={w.day}
                cx={`${(100 * daysBetween(start, w.day)) / span}%`}
                cy={high === low ? "50%" : `${(100 * (high - w.kg)) / (high - low)}%`}
                r={span > 30 ? 3 : 4}
                fill="currentColor"
              >
                <title>
                  {readingDate(w.day)} · {weightLabel(w.kg)}
                </title>
              </circle>
            ))}
          </svg>
        </div>
      ) : (
        <p className="rounded-control bg-canvas p-4 text-muted">No weigh-ins in this range.</p>
      )}
      <figcaption className="mt-2 text-label text-muted">
        <div className="flex flex-wrap justify-between gap-x-2">
          <span>{readingDate(start)}</span>
          <span>{readingDate(end)}</span>
        </div>
        <p className="mt-2" role="status">
          {countLabel(chart.length)} · Missing days stay blank.
        </p>
      </figcaption>
    </figure>
  );
}

function Week({ week, label }: { week: Report["current"]; label: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-divider py-3">
      <div>
        <p className="font-semibold">{label}</p>
        <p className="text-label text-muted">
          {readingDate(week.from)} – {readingDate(week.to)}
        </p>
      </div>
      <div>
        {week.mean !== undefined && (
          <p className="font-bold tabular-nums">{weightLabel(week.mean)}</p>
        )}
        <p className="text-label text-muted">{countLabel(week.count)}</p>
      </div>
    </div>
  );
}

function Dashboard({ data: { state, weights } }: { data: Data }) {
  const [period, choose] = useState<keyof typeof periods>("30 days");
  const weighIn = useWeighIn(state, weights);
  const today = useToday();
  const report = bodySummary(weights, today, period);
  const { latest, recentChange, current, previous, weeklyChange, monthlyChange, monthCount } =
    report;
  return (
    <>
      <div className="grid grid-cols-1 items-start gap-3 @min-[49rem]:grid-cols-[1.25fr_1fr]">
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-title">Body weight</h2>
            <Button onClick={() => weighIn.open()}>
              <Icon src={add} size={20} />
              Log weight
            </Button>
          </div>
          {weighIn.status}
          {latest ? (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-label text-muted">Latest · {readingDate(latest.day)}</p>
                <p className="font-display text-value font-extrabold tracking-tight text-aqua tabular-nums">
                  {weightLabel(latest.kg)}
                </p>
              </div>
              {recentChange && <Change change={recentChange} />}
            </div>
          ) : (
            <p className="mb-4 text-muted">
              Log your first morning weigh-in to start tracking changes.
            </p>
          )}
          <Segments label="Chart range" options={ranges} value={period} onChange={choose} />
          <Plot {...report} />
        </Card>
        <div className="grid min-w-0 grid-cols-1 gap-3">
          <Card>
            <h2 className="text-title">Weekly averages</h2>
            <Week label="Last 7 days" week={current} />
            <Week label="Previous 7 days" week={previous} />
            {weeklyChange === undefined ? (
              <div className="mt-3">
                <p className="font-semibold">Insufficient weekly coverage</p>
                <p className="mt-1 text-label text-muted">
                  Log at least three mornings per week under similar conditions to compare averages.
                </p>
              </div>
            ) : (
              <p className="mt-3">
                Change in average{" "}
                <strong className="text-aqua tabular-nums">{changeLabel(weeklyChange)}</strong>
              </p>
            )}
          </Card>
          <Card>
            <h2 className="text-title">Monthly change</h2>
            <p className="mt-1 mb-2 text-label text-muted">
              Last 30 days · {countLabel(monthCount)}
            </p>
            {monthlyChange ? (
              <Change change={monthlyChange} />
            ) : (
              <p className="text-muted">
                Two readings within 30 days are needed to show a difference.
              </p>
            )}
          </Card>
        </div>
      </div>
      <TargetCard coaching={state.coaching}>
        <Link
          className="inline-flex min-h-touch items-center font-semibold text-aqua"
          to="/insights/review"
        >
          Review targets and history
        </Link>
      </TargetCard>
      <Card className="mt-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-title">Weigh-in history</h2>
          <p className="text-label text-muted">All time · {countLabel(weights.length)}</p>
        </div>
        {weights.length ? (
          <ul className="mt-2 divide-y divide-divider">
            {weights
              .slice()
              .reverse()
              .map((w) => (
                <li key={w.day} className="flex items-center gap-2 py-3">
                  <div className="min-w-0 grow">
                    <div className="flex flex-wrap items-baseline gap-x-4">
                      <span className="font-semibold tabular-nums">{weightLabel(w.kg)}</span>
                      <span className="text-muted">{readingDate(w.day)}</span>
                    </div>
                    {w.note && (
                      <p className="mt-1 text-label whitespace-pre-wrap text-muted [overflow-wrap:anywhere]">
                        {w.note}
                      </p>
                    )}
                  </div>
                  <IconButton
                    icon={edit}
                    label={`Edit weigh-in for ${readingDate(w.day)}`}
                    onClick={() => weighIn.open(w)}
                  />
                </li>
              ))}
          </ul>
        ) : (
          <p className="mt-2 text-muted">No saved weigh-ins yet.</p>
        )}
      </Card>
      {weighIn.editor}
    </>
  );
}

export default function BodyInsights() {
  const [refresh, retry] = useState(0);
  const data = useLiveQuery(() => repository.readMeasurements().catch(() => null), [refresh]);
  if (data === undefined) return <LoadingState label="Reading weigh-ins…" />;
  if (!data)
    return (
      <ErrorState
        title="Can’t open weigh-ins"
        description="Check local storage and try again."
        action={<Button onClick={() => retry(refresh + 1)}>Retry</Button>}
      />
    );
  return <Dashboard data={data} />;
}
