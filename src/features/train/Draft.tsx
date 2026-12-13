import { useLocation, useNavigate } from "react-router";
import { Progress } from "../../shared/Feedback";
import { CheckIn } from "./CheckIn";
import { resultText, SetEntry, setLabel } from "./SetEntry";
import { useWorkout } from "./useWorkout";

import add from "@material-symbols/svg-400/rounded/add.svg";
import { useLayoutEffect, useRef, useState } from "react";
import type { Session, Version } from "../../data/database";
import { repository } from "../../data/repository";
import { available, catalogue, matches, type Library } from "../../domain/library";
import { prescriptionFor } from "../../domain/catalogue";
import { emptyName, prescription } from "../../domain/plan";
import { Button, Card, Icon } from "../../shared/Actions";
import { Choice, Field } from "../../shared/Fields";
import { Overlay } from "../../shared/Overlay";
import { workout, exerciseName } from "../../domain/workout";
import { ExerciseOptions, SessionPlan } from "./SessionPlan";
import { Discard, writeError } from "./session";

function AddExercise({
  library,
  session,
  version,
  close,
}: {
  library?: Library;
  session: Session;
  version: Version;
  close: () => void;
}) {
  const [includeAll, setIncludeAll] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const results = catalogue(library).filter(
    (e) => matches(e, text) && (includeAll || available(e, library)),
  );
  async function choose(id: string) {
    setBusy(true);
    try {
      await repository.addExercise(version, session, id);
      close();
    } catch (reason) {
      setError(writeError(reason));
      setBusy(false);
    }
  }
  return (
    <Overlay
      title="Add exercise"
      sheet
      onDismiss={() => {
        if (!busy) close();
      }}
    >
      <Field label="Search exercises" value={text} onChange={(e) => setText(e.target.value)} />
      <Choice
        label="Include unavailable"
        checked={includeAll}
        onChange={(e) => setIncludeAll(e.target.checked)}
      />
      <p className="mt-3 text-muted">Select an exercise to add the displayed sets to this draft.</p>
      {error && (
        <p className="mt-2 text-error" role="alert">
          {error}
        </p>
      )}
      <div className="mt-3 grid max-h-[45dvh] gap-2 overflow-y-auto p-2">
        {results.length === 0 && <p role="status">No matches. Try a shorter name.</p>}
        {results.map((exercise) => (
          <button
            key={exercise.id}
            type="button"
            className="rounded-control bg-surface p-3 text-left hover:bg-selected"
            disabled={busy}
            onClick={() => choose(exercise.id)}
          >
            <span className="block font-semibold">{exercise.name}</span>
            <span className="text-label text-muted">
              {prescription(prescriptionFor(exercise))}
              {!available(exercise, library) && " · Unavailable"}
            </span>
          </button>
        ))}
      </div>
    </Overlay>
  );
}

export function Draft(props: {
  library?: Library;
  session: Session;
  version: Version;
  exit: () => void;
}) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [adding, setAdding] = useState(false);
  const { session, version, log, submit, retry, error, saving, busy, stale } = useWorkout(props);
  const { snapshot, completedWorkingSets: completed } = session;
  const { slot, rows } = snapshot;
  const model = workout(snapshot, log, completed);
  const { current, total } = model;
  const focused = !!current && !!log.layout?.focus;
  const custom = slot === emptyName;
  const skipped = Object.values(session.changes ?? {}).includes(null);
  const last = log.sets.at(-1);
  const lastRow = model.rows.find((item) => item.row.id === last?.rowId);
  const checking = log.phase === "asking";
  const blocked = saving || !!error;
  const summary = [
    log.checkIn.sleep && `Sleep · ${log.checkIn.sleep}`,
    log.checkIn.energy && `Energy · ${log.checkIn.energy}`,
    log.checkIn.soreness && `Soreness · ${log.checkIn.soreness}`,
    log.checkIn.muscles.join(", "),
  ].filter(Boolean);
  const focus = useRef<HTMLDivElement>(null);
  const step = checking ? "check-in" : (current?.key ?? "end");
  const previous = useRef(step);
  useLayoutEffect(() => {
    if (previous.current !== step || error) {
      focus.current?.focus({ preventScroll: true });
      document.getElementById("main")?.scrollTo(0, 0);
    }
    previous.current = step;
  }, [step, error]);

  return (
    <div className="grid gap-4">
      <div className="grid gap-2 rounded-control" tabIndex={-1} ref={focus}>
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <h2 className="text-title">{custom ? "Custom workout" : slot}</h2>
          <p className={error ? "text-label text-error" : "text-label text-muted"}>
            {error ? "Changes not saved" : saving ? "Saving…" : "Saved on this device"}
          </p>
        </div>
        {rows.length > 0 && (
          <Progress
            label={`${completed} of ${total} sets completed`}
            value={completed}
            max={total}
          />
        )}
        {model.skipped > 0 && (
          <p className="text-label text-muted">
            {model.skipped} sets skipped · Restore from today’s plan
          </p>
        )}
        {error && (
          <Card elevated className="grid gap-3">
            <p role="alert" className="text-error">
              {error} {!stale && "Keep this screen open until your changes are saved."}
            </p>
            {stale ? (
              <Button onClick={() => window.location.reload()}>Reopen saved draft</Button>
            ) : (
              <Button onClick={retry}>Retry</Button>
            )}
          </Card>
        )}
        <div role="status" aria-atomic="true">
          {last && lastRow && (
            <div className="flex flex-wrap items-center justify-between gap-x-2 rounded-control bg-selected py-1 pr-1 pl-3">
              <div>
                <p className="font-semibold text-aqua">
                  {setLabel(last)} saved · {exerciseName(lastRow.row, last.exerciseId)}
                </p>
                <p className="text-label">{resultText(last)}</p>
              </div>
              <Button
                variant="secondary"
                disabled={
                  busy || stale || !!lastRow.settings.correction || (last.warmup && lastRow.warmup)
                }
                onClick={() => submit("undo")}
              >
                Undo
              </Button>
            </div>
          )}
        </div>
      </div>
      {current &&
        (checking ? (
          <CheckIn
            answers={log.checkIn}
            change={(value) => submit({ type: "checkIn", value })}
            proceed={submit}
            disabled={busy || stale}
          />
        ) : (
          <div className="grid gap-3">
            <div className="flex flex-wrap justify-between gap-2">
              <Button
                variant="secondary"
                aria-pressed={focused}
                aria-disabled={busy || stale}
                disabled={stale}
                onClick={() => submit({ type: "focus" })}
              >
                {focused ? "Exit focus" : "Focus mode"}
              </Button>
              <ExerciseOptions
                key={current.key}
                item={current}
                run={submit}
                disabled={busy || stale}
              />
            </div>
            <SetEntry
              day={session.day}
              key={current.key}
              current={current}
              total={rows.length}
              library={props.library}
              saving={blocked}
              entry={log.unfinished[current.key]}
              focused={focused}
              change={(value) => submit({ type: "entry", value })}
              complete={() => submit("complete")}
              disabled={busy || stale}
            />
          </div>
        ))}
      {!current && rows.length > 0 && (
        <Card>
          <h2 className="text-title">
            {model.skipped ? "No remaining sets" : "All planned sets logged"}
          </h2>
          <p className="mt-1 text-muted">
            {completed
              ? "Review your sets before saving."
              : "Restore an exercise and complete a working set to save."}
          </p>
        </Card>
      )}
      {completed > 0 && (
        <Button
          variant={current ? "secondary" : "primary"}
          disabled={blocked}
          onClick={() => navigate(`/workout/${session.id}/review`, { replace: true, state })}
        >
          Review workout
        </Button>
      )}
      {!focused && log.phase === "answered" && summary.length > 0 && (
        <p className="text-label text-muted">Check-in · {summary.join(" · ")}</p>
      )}
      {!focused && custom && (
        <Button disabled={blocked} onClick={() => setAdding(true)}>
          <Icon src={add} />
          Add exercise
        </Button>
      )}
      {!focused && (
        <>
          {skipped && <p className="text-label">Optional glute machine omitted today.</p>}
          <SessionPlan
            changes={session.changes}
            model={model}
            log={log}
            run={submit}
            disabled={busy || stale}
          />
        </>
      )}
      <Button variant="outline" disabled={blocked} onClick={props.exit}>
        Leave and resume later
      </Button>
      <Discard session={session} version={version} after={props.exit} />
      {adding && (
        <AddExercise
          library={props.library}
          session={session}
          version={version}
          close={() => setAdding(false)}
        />
      )}
    </div>
  );
}
