import "./home.css";
import code from "@material-symbols/svg-400/rounded/code.svg";
import { type Dispatch, useLayoutEffect, useRef, useState } from "react";
import { selectionError } from "../../application/home";
import { Link } from "react-router";
import { Button, Icon, Card } from "../../shared/Actions";
import { Field } from "../../shared/Fields";
import { ConfirmDialog, Overlay } from "../../shared/Overlay";
import { type HomeAction, type HomeExamples, type HomeModel, localDay, type Slot } from "./model";
import { Attendance, BodyWeight, RecentProgress } from "./Summary";
import { Picker, Workout } from "./Workout";
import { useToday } from "../../shared/useToday";
import { useWeighIn } from "../body/WeighIn";
import { reminderDue } from "../../domain/preferences";
import type { Control, Measurement, Session } from "../../data/database";
import { Discard, useStart } from "../train/session";

const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "long" });
const dateLabel = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
});

function WeightEntry({ onApply }: { onApply: (kg: number) => void }) {
  const [value, setValue] = useState("");
  const valid = Number(value) > 0 && Number.isFinite(Number(value));
  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) onApply(Number(value));
      }}
    >
      <Field
        type="number"
        inputMode="decimal"
        step="0.1"
        min="0.1"
        required
        label="Weight (kg)"
        placeholder="0.0"
        hint="Use a sample value. This updates today’s preview only and replaces any reading for today."
        value={value}
        onChange={(event) => setValue(event.target.value)}
        error={value && !valid ? "Enter a weight above zero." : undefined}
      />
      <Button type="submit" disabled={!valid}>
        Preview weight
      </Button>
    </form>
  );
}

type HomeProps = {
  model: HomeModel;
  sample: boolean;
  measurements: Measurement[];
  draft?: Session;
  version: Control;
  save: (slot: Slot) => Promise<void>;
  restore: () => void;
  versionKey: string;
  dispatch: Dispatch<HomeAction>;
  examples?: HomeExamples;
};

type Dialog = "picker" | "resume" | "discard" | "weight" | "examples";

export function Home({
  model,
  dispatch,
  examples,
  sample,
  draft,
  measurements,
  version,
  save,
  restore,
  versionKey,
}: HomeProps) {
  const [dialog, open] = useState<Dialog | null>(null);
  const actions = useStart(version);
  const weighIn = useWeighIn(version, measurements);
  const today = useToday();
  const { session, workouts } = model;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState<Slot>();
  const workoutPanel = useRef<HTMLElement>(null);
  const focusWorkout = useRef(false);
  const dismiss = () => {
    setError(undefined);
    open(null);
  };
  async function choose(slot: Slot) {
    if (sample) {
      change({ type: "choose", slot });
      return;
    }
    setSaving(true);
    setError(undefined);
    try {
      await save(slot);
      setSaved(slot);
      focusWorkout.current = true;
      dismiss();
    } catch (reason) {
      setError(selectionError(reason));
    } finally {
      setSaving(false);
    }
  }
  const picker = { workouts, preview: sample, saving, error, onChoose: choose };
  function change(action: HomeAction) {
    focusWorkout.current = action.type !== "weigh";
    dispatch(action);
    dismiss();
  }
  useLayoutEffect(() => {
    if (focusWorkout.current) {
      workoutPanel.current?.focus();
      focusWorkout.current = false;
    }
  });

  return (
    <div className="home-layout mx-auto w-full max-w-[65rem]">
      <div className="home-day flex flex-wrap items-center justify-between gap-x-2">
        <time dateTime={localDay(today)} className="text-body sm:text-base">
          {weekday.format(today)}, {dateLabel.format(today)}
        </time>
        {import.meta.env.DEV && examples ? (
          <button
            type="button"
            aria-label={sample ? "Home preview · Sample" : "Home preview"}
            onClick={() => open("examples")}
            aria-haspopup="dialog"
            className="flex items-center gap-1.5 rounded-lg px-1 text-label text-muted hover:text-aqua"
          >
            <Icon src={code} size={18} />
            {sample ? "Preview · Sample" : "Preview"}
          </button>
        ) : (
          <span className="text-label text-muted">On this device</span>
        )}
      </div>
      <p role="status" className="sr-only">
        {!sample &&
          saved &&
          session.state === "ready" &&
          session.slot === saved &&
          `${saved} saved as your next workout.`}
      </p>
      <div className="home-grid">
        <section
          ref={workoutPanel}
          aria-label="Workout"
          tabIndex={-1}
          className="workout-panel min-w-0 rounded-card"
        >
          <Workout
            session={session}
            picker={picker}
            storedDraft={!!draft}
            busy={actions.busy}
            change={() => open("picker")}
            start={() => (sample ? change({ type: "start" }) : actions.start())}
            resume={() => (draft ? actions.resume(draft) : open("resume"))}
            discard={() => open("discard")}
          />
          {actions.error && (
            <p role="alert" className="mt-2 text-error">
              {actions.error}
            </p>
          )}
          {draft && <Discard key={draft.id} session={draft} version={version} />}
        </section>
        <div className="home-metrics">
          <Attendance
            today={today}
            completedDays={model.completedDays}
            weeklyGoal={model.weeklyGoal}
          />
          <BodyWeight
            sample={sample}
            weights={model.weights}
            status={weighIn.status}
            onLog={() => (sample ? open("weight") : weighIn.open())}
          />
        </div>
        {model.latest && (
          <Card className="home-card">
            <div className="flex flex-wrap items-center justify-between gap-x-2">
              <h2 className="text-title">Last workout</h2>
              <Link
                className="inline-flex min-h-touch items-center font-bold text-aqua"
                to={`/history/${model.latest.id}`}
              >
                View workout
              </Link>
            </div>
            <p className="mt-2 font-semibold text-aqua">
              {model.latest.name} · {model.latest.partial ? "Partial" : "Complete"}
            </p>
            <p className="text-muted">
              {model.latest.completed} working {model.latest.completed === 1 ? "set" : "sets"} ·{" "}
              <time dateTime={model.latest.day}>{model.latest.day}</time>
            </p>
            {model.latest.note && <p className="mt-2 whitespace-pre-wrap">{model.latest.note}</p>}
          </Card>
        )}
        {model.progress && <RecentProgress progress={model.progress} />}
        {!sample &&
          !draft &&
          (model.latest || model.weights.length > 0) &&
          reminderDue(version, today) && (
            <Link
              to="/settings#backup"
              state={{ from: "/" }}
              className="flex min-h-touch items-center justify-between gap-3 rounded-card bg-surface px-4 py-3 font-semibold text-aqua"
            >
              Backup due · Export your records
            </Link>
          )}
      </div>

      {dialog === "picker" && session.state === "ready" && (
        <Overlay sheet title="Change next workout" onDismiss={saving ? () => {} : dismiss}>
          <Picker key={versionKey} current={session.slot} {...picker} />
        </Overlay>
      )}
      {weighIn.editor}
      {dialog === "weight" && sample && (
        <Overlay sheet title="Log body weight" onDismiss={dismiss}>
          <WeightEntry
            onApply={(kg) => change({ type: "weigh", reading: { day: localDay(today), kg } })}
          />
        </Overlay>
      )}
      {dialog === "resume" && session.state === "active" && (
        <Overlay sheet title={`${session.slot} preview`} onDismiss={dismiss}>
          <p className="font-bold">{session.exercise}</p>
          <p className="mt-1">
            {session.completed} of {workouts[session.slot].sets} sets completed
          </p>
          <p className="my-4 text-muted">
            Workout logging is unavailable in this preview. Reloading clears any changes.
          </p>
          <Button className="w-full" onClick={dismiss}>
            Back to Home
          </Button>
        </Overlay>
      )}
      {dialog === "discard" && session.state === "active" && (
        <ConfirmDialog
          title="Discard workout?"
          description={`This clears your ${session.slot} preview. ${session.slot} will stay up next.`}
          confirmLabel="Discard"
          onDismiss={dismiss}
          onConfirm={() => change({ type: "discard" })}
        />
      )}
      {import.meta.env.DEV && examples && dialog === "examples" && (
        <Overlay sheet title="Home preview" onDismiss={dismiss}>
          <p className="mb-4 text-muted">
            Sample data is separate from your saved workout. Switching examples clears preview
            changes.
          </p>
          <div className="grid gap-2">
            {sample && (
              <Button
                onClick={() => {
                  focusWorkout.current = true;
                  restore();
                  dismiss();
                }}
              >
                Back to local data
              </Button>
            )}
            {(
              [
                ["first", "First use"],
                ["ready", "Ready"],
                ["active", "In progress"],
              ] as const
            ).map(([key, label]) => (
              <Button
                key={key}
                variant={sample && session.state === key ? "primary" : "outline"}
                onClick={() => change({ type: "preview", model: examples[key](today) })}
              >
                {label}
              </Button>
            ))}
            <Link
              className="mt-2 inline-flex min-h-touch items-center justify-center text-aqua underline"
              to="/dev/components"
            >
              Component preview
            </Link>
          </div>
        </Overlay>
      )}
    </div>
  );
}
