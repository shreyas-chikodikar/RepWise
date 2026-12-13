import "./train.css";
import arrow from "@material-symbols/svg-400/rounded/arrow_back.svg";
import add from "@material-symbols/svg-400/rounded/add.svg";
import chevron from "@material-symbols/svg-400/rounded/chevron_right.svg";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useReducer } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import upper from "../../assets/upper.webp";
import lower from "../../assets/lower.webp";
import { repository } from "../../data/repository";
import { emptyName, setCount } from "../../domain/plan";
import { type Slot, slots, summarise, type Template } from "../../domain/programme";
import { Button, Card, Icon, iconAction } from "../../shared/Actions";
import { ErrorState, LoadingState } from "../../shared/Feedback";
import { Draft } from "./Draft";
import { Editor } from "./Editor";
import { Preview } from "./Preview";
import { useStart } from "./session";

export type TrainingData = Awaited<ReturnType<typeof repository.readTraining>>;
const descriptions: Record<Slot, string> = {
  "Upper A": "Strength emphasis",
  "Lower A": "Squat and posterior chain",
  "Upper B": "Hypertrophy emphasis",
  "Lower B": "Glutes and unilateral work",
};
const slug = (slot: Slot) => slot.toLowerCase().replace(" ", "-");

function Option({ template, edit }: { template: Template; edit: boolean }) {
  const { slot, rows } = template;
  return (
    <Link
      to={`/train/${edit ? "edit" : "preview"}/${slug(slot)}`}
      className="flex min-h-touch items-center justify-between gap-3 rounded-control border border-divider bg-surface px-4 py-3 hover:bg-raised"
    >
      <div>
        <span className="font-display text-title font-extrabold">{slot}</span>
        <p className="text-label text-muted">
          {rows.length} exercises · {setCount(rows)} sets
        </p>
      </div>
      <Icon src={chevron} />
    </Link>
  );
}

function List({ data, edit }: { data: TrainingData; edit: boolean }) {
  const { state, templates, active } = data;
  const actions = useStart(state);
  const next = edit || active ? undefined : templates.find((t) => t.slot === state.next);
  return (
    <div className="grid gap-4">
      {edit && (
        <p className="text-muted">
          Choose a template to edit future workouts. Your saved draft and history stay unchanged.
        </p>
      )}
      {!edit && active && (
        <Card elevated className="grid gap-2">
          <p className="font-bold text-aqua">In progress</p>
          <h2 className="text-screen">
            {active.source === "empty" ? "Custom workout" : active.snapshot.slot}
          </h2>
          <p className="text-muted">
            Saved on this device · {active.snapshot.rows.length}{" "}
            {active.snapshot.rows.length === 1 ? "exercise" : "exercises"}
          </p>
          <Button className="mt-2 w-full" onClick={() => actions.resume(active)}>
            Resume workout
          </Button>
        </Card>
      )}
      {next && (
        <Card className="home-card workout-card">
          <div className="workout-summary">
            <div className="relative z-10">
              <p className="font-semibold text-aqua">Up next</p>
              <h2 className="my-2 text-value">{next.slot}</h2>
              <p className="workout-count">
                <span>{next.rows.length} exercises</span> · <span>{setCount(next.rows)} sets</span>
              </p>
            </div>
            <img
              alt=""
              src={summarise(next).region === "upper" ? upper : lower}
              className="muscle-map"
              width="600"
              height="600"
            />
          </div>
          <Link
            className="relative flex min-h-touch items-center justify-center gap-2 rounded-control bg-aqua p-3 text-center font-bold text-on-aqua hover:bg-hover"
            to={`/train/preview/${slug(next.slot)}`}
          >
            Preview workout
            <Icon src={chevron} />
          </Link>
        </Card>
      )}
      {!edit && (
        <Link
          to="/train/library"
          className="flex min-h-touch items-center justify-between gap-2 rounded-control bg-selected px-4 py-3 font-bold text-aqua hover:bg-raised"
        >
          Exercise library <Icon src={chevron} />
        </Link>
      )}
      {!edit && <h2 className="mt-1 text-title">{next ? "Other workouts" : "Workouts"}</h2>}
      <div className="grid gap-2">
        {templates
          .filter((t) => t !== next)
          .map((t) => (
            <Option key={t.slot} edit={edit} template={t} />
          ))}
      </div>
      {!edit && !active && (
        <Button
          variant="outline"
          className="w-full"
          disabled={actions.busy}
          onClick={() => actions.start({ slot: emptyName })}
        >
          <Icon src={add} />
          Start empty workout
        </Button>
      )}
      {actions.error && (
        <p role="alert" className="text-error">
          {actions.error}
        </p>
      )}
    </div>
  );
}

type Screen = "list" | "preview" | "templates" | "edit" | "draft";

export function Training({ screen }: { screen: Screen }) {
  const { id } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const slot = slots.find((key) => slug(key) === id);
  const [refresh, retry] = useReducer((n) => n + 1, 0);
  const data = useLiveQuery(async () => {
    try {
      return await repository.readTraining();
    } catch {
      return null;
    }
  }, [refresh]);
  useEffect(() => {
    window.addEventListener("focus", retry);
    return () => window.removeEventListener("focus", retry);
  }, []);
  const back =
    screen === "edit"
      ? "/train/templates"
      : screen === "draft" && state?.from === "/history"
        ? "/history"
        : screen === "draft" && state?.from === "/"
          ? "/"
          : "/train";
  const title =
    screen === "list"
      ? "Train"
      : screen === "templates"
        ? "Edit templates"
        : screen === "draft"
          ? "Active workout"
          : (slot ?? "Workout");
  return (
    <div className="train-page mx-auto w-full max-w-2xl">
      <div className="mb-4 flex flex-wrap items-center gap-x-2">
        {screen !== "list" && (
          <Link
            to={back}
            replace
            aria-label={
              back === "/"
                ? "Back to Home"
                : back === "/history"
                  ? "Back to History"
                  : back === "/train"
                    ? "Back to Train"
                    : "Back to templates"
            }
            className={iconAction}
          >
            <Icon src={arrow} />
          </Link>
        )}
        <h1 tabIndex={-1} className="rounded-lg text-screen">
          {title}
        </h1>
        {screen === "list" && (
          <Link
            className="ml-auto inline-flex min-h-touch items-center rounded-lg font-medium text-aqua"
            to="/train/templates"
          >
            Edit templates
          </Link>
        )}
        {(screen === "edit" || screen === "preview") && (
          <span className="ml-auto font-semibold text-aqua">
            {screen === "edit" ? "Edit template" : "Preview"}
          </span>
        )}
      </div>
      {data === undefined ? (
        <LoadingState label="Opening workouts…" />
      ) : data === null ? (
        <ErrorState
          title="Can’t open workouts"
          description="Check your browser storage and try again."
          action={<Button onClick={retry}>Try again</Button>}
        />
      ) : (
        <Content
          screen={screen}
          data={data}
          slot={slot}
          id={id}
          exit={() => navigate(back, { replace: true })}
        />
      )}
    </div>
  );
}

function Content({
  screen,
  data,
  id,
  slot,
  exit,
}: {
  screen: Screen;
  data: TrainingData;
  id?: string;
  slot?: Slot;
  exit: () => void;
}) {
  if (screen === "list" || screen === "templates")
    return <List data={data} edit={screen === "templates"} />;
  if (screen === "draft") {
    if (!data.active || data.active.id !== id)
      return (
        <ErrorState
          title="This draft is no longer open"
          action={
            <Link className="inline-flex min-h-touch items-center font-bold text-aqua" to="/">
              Go to Home
            </Link>
          }
        />
      );
    return (
      <Draft
        library={data.state.library}
        key={id}
        session={data.active}
        version={data.state}
        exit={exit}
      />
    );
  }
  const template = data.templates.find((t) => t.slot === slot);
  if (!template)
    return (
      <ErrorState
        title="Workout not found"
        action={
          <Link to="/train" className="font-bold text-aqua">
            Return to Train
          </Link>
        }
      />
    );
  if (screen === "edit") return <Editor key={id} template={template} version={data.state} />;
  return (
    <Preview key={id} template={template} data={data} description={descriptions[template.slot]} />
  );
}
