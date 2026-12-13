import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import type { Control, Session } from "../../data/database";
import { repository, StaleData } from "../../data/repository";
import type { LoggedSet } from "../../domain/log";
import { finishPlan } from "../../domain/review";
import { exerciseName, restoreEntry } from "../../domain/workout";
import { Button, Card } from "../../shared/Actions";
import { Overlay } from "../../shared/Overlay";
import { localDay } from "../home/model";
import { SetForm, setLabel } from "../train/SetEntry";
import { WorkoutResults, WorkoutSummary } from "../train/WorkoutSummary";
import { writeError } from "../train/session";

interface Editing {
  state: Control;
  session: Session;
  set?: LoggedSet;
}

function Correction({
  target,
  close,
  done,
}: {
  target: Editing;
  close: () => void;
  done: () => void;
}) {
  const { state, session, set } = target;
  const [entry, change] = useState(() => set && restoreEntry(set));
  const [note, update] = useState(session.note ?? "");
  const [busy, saving] = useState(false);
  const [error, fail] = useState("");
  const [stale, conflict] = useState(false);
  const pending = useRef(false);
  const row = session.snapshot.rows.find((r) => r.id === set?.rowId);
  function dismiss() {
    if (!pending.current) close();
  }
  async function save() {
    if (pending.current || stale) return;
    pending.current = true;
    saving(true);
    fail("");
    try {
      await repository.correct(
        state,
        session,
        set && entry ? { entry, index: session.log?.sets.indexOf(set) ?? -1 } : { note },
      );
      done();
    } catch (reason) {
      conflict(reason instanceof StaleData);
      fail(writeError(reason));
      pending.current = false;
      saving(false);
    }
  }
  const label = busy ? "Saving…" : error ? "Retry save" : "Save correction";
  return (
    <Overlay sheet title={set ? `Edit ${setLabel(set)}` : "Edit workout note"} onDismiss={dismiss}>
      <div className="train-page grid grid-cols-1 gap-2">
        {set && row && (
          <p className="font-semibold text-aqua">{exerciseName(row, set.exerciseId)}</p>
        )}
        <p className="text-label text-muted">
          {session.day} · Updates saved history and records. Attendance and rotation stay the same.
        </p>
        {!stale &&
          (set && entry ? (
            <SetForm
              library={state.library}
              exercise={set}
              entry={entry}
              warmup={!!set.warmup}
              change={change}
              complete={save}
              disabled={busy}
              submitLabel={label}
            />
          ) : (
            <>
              <label className="grid min-w-0 gap-2 font-semibold">
                Workout note (optional)
                <textarea
                  className="w-full min-w-0 rounded-control border border-outline bg-canvas px-3 py-2 font-normal"
                  rows={4}
                  value={note}
                  disabled={busy}
                  onChange={(e) => update(e.target.value)}
                />
              </label>
              <Button disabled={busy} onClick={save}>
                {label}
              </Button>
            </>
          ))}
        {error && (
          <p role="alert" className="text-error">
            {error}
          </p>
        )}
        <Button variant="outline" disabled={busy} onClick={dismiss}>
          {stale ? "View latest workout" : "Cancel"}
        </Button>
      </div>
    </Overlay>
  );
}

export function Detail({
  session,
  history,
  state,
}: {
  session: Session;
  history: Session[];
  state: Control;
}) {
  const [target, edit] = useState<Editing>();
  const [message, notify] = useState("");
  const [busy, starting] = useState(false);
  const [error, fail] = useState("");
  const pending = useRef(false);
  const navigate = useNavigate();
  const plan = finishPlan(session, null);
  const answers = session.log?.checkIn;
  const checkIn =
    answers &&
    [
      answers.sleep && `Sleep · ${answers.sleep}`,
      answers.energy && `Energy · ${answers.energy}`,
      answers.soreness && `Soreness · ${answers.soreness}`,
      answers.muscles.join(", "),
    ]
      .filter(Boolean)
      .join(" · ");
  function open(set?: LoggedSet) {
    notify("");
    edit({ session, state, set });
  }
  async function repeat() {
    if (pending.current || state.openSessionId) return;
    pending.current = true;
    fail("");
    starting(true);
    try {
      const draft = await repository.repeat(
        state,
        session,
        localDay(new Date()),
        Intl.DateTimeFormat().resolvedOptions().timeZone,
      );
      navigate(`/workout/${draft.id}`, { state: { from: "/history" } });
    } catch (reason) {
      fail(writeError(reason));
      pending.current = false;
      starting(false);
    }
  }
  return (
    <div className="grid grid-cols-1 gap-4">
      <WorkoutSummary session={session} plan={plan} />
      {state.openSessionId && !busy ? (
        <Card>
          <p>Finish or discard your open workout before repeating this one.</p>
          <Link
            className="inline-flex min-h-touch items-center font-bold text-aqua"
            to={`/workout/${state.openSessionId}`}
            state={{ from: "/history" }}
          >
            Resume workout
          </Link>
        </Card>
      ) : (
        <div className="grid gap-2">
          <Button disabled={busy} onClick={repeat}>
            {busy ? "Starting…" : "Repeat workout"}
          </Button>
          <p className="text-label text-muted">
            Start with the saved plan and zero completed sets. Skipped work is available again.
          </p>
        </div>
      )}
      {error && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <h2 className="text-title">Workout note</h2>
          <button type="button" className="font-bold text-aqua" onClick={() => open()}>
            {session.note ? "Edit note" : "Add note"}
          </button>
        </div>
        {session.note && <p className="mb-2 whitespace-pre-wrap">{session.note}</p>}
        <p className="text-label text-muted">
          Check-in ·{" "}
          {checkIn || (session.log?.phase === "skipped" ? "Skipped" : "No answers recorded")}
        </p>
      </Card>
      <p role="status" className="text-success empty:hidden">
        {message}
      </p>
      <WorkoutResults
        session={session}
        history={history}
        library={state.library}
        plan={plan}
        edit={open}
      />
      {target && (
        <Correction
          target={target}
          close={() => edit(undefined)}
          done={() => {
            edit(undefined);
            notify("Correction saved");
          }}
        />
      )}
    </div>
  );
}
