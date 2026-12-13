import arrow from "@material-symbols/svg-400/rounded/arrow_forward.svg";
import expand from "@material-symbols/svg-400/rounded/arrow_drop_down.svg";
import { useState } from "react";
import lower from "../../assets/lower.webp";
import upper from "../../assets/upper.webp";
import { Button, Card, Icon } from "../../shared/Actions";
import { Progress } from "../../shared/Feedback";
import { type HomeModel, type Slot, slots } from "./model";

export function Picker({
  current,
  onChoose,
  workouts,
  preview,
  saving,
  error,
}: {
  workouts: HomeModel["workouts"];
  preview: boolean;
  saving: boolean;
  error?: string;
  current?: Slot;
  onChoose: (slot: Slot) => void;
}) {
  const [choice, select] = useState(current);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (choice && !saving) onChoose(choice);
      }}
    >
      <fieldset className="min-w-0" disabled={saving}>
        <legend className="mb-3 text-muted">
          {current
            ? "Choose what comes next in your rotation."
            : "Choose where to begin. You can start the workout separately."}
        </legend>
        <div className="grid gap-2">
          {slots.map((slot) => {
            const workout = workouts[slot];
            return (
              <label
                key={slot}
                className="flex min-h-touch items-center gap-3 rounded-control border border-divider bg-canvas px-3 py-2 has-checked:border-aqua has-checked:bg-selected has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
              >
                <input
                  type="radio"
                  className="size-5 shrink-0"
                  name="next"
                  checked={choice === slot}
                  onChange={() => select(slot)}
                />
                <span className="flex grow flex-wrap items-baseline justify-between gap-x-2">
                  <span className="font-bold">{slot}</span>
                  <span className="text-label text-muted">
                    {workout.exercises} exercises · {workout.sets} sets
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      {error && (
        <p role="alert" className="mt-3 text-error">
          {error}
        </p>
      )}
      <Button className="mt-4 w-full" type="submit" disabled={!choice || saving}>
        {saving ? "Saving…" : preview ? "Set next workout" : "Save next workout"}
      </Button>
    </form>
  );
}

type NextProps = {
  session: HomeModel["session"];
  picker: Parameters<typeof Picker>[0];
  storedDraft: boolean;
  busy?: boolean;
  change: () => void;
  start: () => void;
  resume: () => void;
  discard: () => void;
};

export function Workout({
  session,
  picker,
  storedDraft,
  busy,
  change,
  start,
  resume,
  discard,
}: NextProps) {
  const { workouts } = picker;
  if (session.state === "first")
    return (
      <Card className="home-card">
        <h2 className="mb-2 text-screen">Choose your next workout</h2>
        <Picker {...picker} />
      </Card>
    );
  if (session.state === "custom")
    return (
      <Card className="home-card workout-card grid gap-3">
        <h2 className="font-sans text-body text-aqua">In progress</h2>
        <p className="font-display text-screen font-extrabold">Custom workout</p>
        <p>
          {session.exercises} {session.exercises === 1 ? "exercise" : "exercises"} · {session.sets}{" "}
          sets
        </p>
        <p className="text-muted">{session.exercise}</p>
        {session.sets > 0 && (
          <Progress
            label={`${session.completed} of ${session.sets} sets completed`}
            value={session.completed}
            max={session.sets}
          />
        )}
        <Button onClick={resume}>
          Resume workout
          <Icon src={arrow} />
        </Button>
      </Card>
    );
  const workout = workouts[session.slot];
  const active = session.state === "active";
  return (
    <Card className="home-card workout-card">
      <div className="workout-summary">
        <div className="relative z-10">
          <h2 className="font-sans text-body font-semibold tracking-normal text-aqua">
            {active ? "In progress" : "Up next"}
          </h2>
          {active ? (
            <p className="my-2 font-display text-value font-extrabold tracking-tight">
              {session.slot}
            </p>
          ) : (
            <button
              type="button"
              className="flex max-w-full items-center gap-1 rounded-lg font-display text-value font-extrabold tracking-tight hover:text-aqua"
              aria-label={`${session.slot}, change next workout`}
              aria-haspopup="dialog"
              onClick={change}
            >
              {session.slot}
              <Icon src={expand} size={23} />
            </button>
          )}
          {active ? (
            <p className="text-body">
              {session.completed} of {workout.sets} sets completed
            </p>
          ) : (
            <p className="workout-count text-body">
              <span>{workout.exercises} exercises</span> · <span>{workout.sets} sets</span>
            </p>
          )}
        </div>
        <img
          src={workout.region === "upper" ? upper : lower}
          alt=""
          className="muscle-map"
          width="600"
          height="600"
        />
      </div>
      {active && (
        <div className="relative mb-4">
          <Progress label={session.exercise} value={session.completed} max={workout.sets} />
        </div>
      )}
      <Button
        disabled={busy}
        className="relative w-full text-base"
        onClick={active ? resume : start}
      >
        <span className="grow pl-6">{active ? "Resume workout" : "Start workout"}</span>
        <Icon src={arrow} />
      </Button>
      {active && !storedDraft && (
        <button
          className="mt-1 w-full rounded-control text-error hover:bg-raised"
          type="button"
          onClick={discard}
        >
          Discard workout
        </button>
      )}
    </Card>
  );
}
