import { useLiveQuery } from "dexie-react-hooks";
import { useReducer, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router";
import { repository, StaleData } from "../../data/repository";

import { slots } from "../../domain/programme";
import { finishPlan, latestSession } from "../../domain/review";

import { Button, Card } from "../../shared/Actions";
import { ErrorState, LoadingState } from "../../shared/Feedback";
import { WorkoutResults, WorkoutSummary } from "./WorkoutSummary";
import { writeError } from "./session";
import { useWorkout } from "./useWorkout";

type Data = Exclude<Awaited<ReturnType<typeof repository.readReview>>, string>;

export function Review() {
  const { id = "" } = useParams();
  const [refresh, retry] = useReducer((n) => n + 1, 0);
  const data = useLiveQuery(async () => {
    try {
      return await repository.readReview(id);
    } catch {
      return null;
    }
  }, [id, refresh]);
  return (
    <div className="train-page mx-auto w-full max-w-2xl">
      <h1 className="mb-4 rounded-lg text-screen" tabIndex={-1}>
        Review workout
      </h1>
      {data === undefined ? (
        <LoadingState label="Opening review…" />
      ) : data === null ? (
        <ErrorState title="Can’t open review" action={<Button onClick={retry}>Retry</Button>} />
      ) : data === "saved" ? (
        <Navigate to="/" replace />
      ) : data === "missing" ? (
        <ErrorState
          title="This draft is no longer open"
          action={
            <Link className="text-aqua underline" to="/">
              Go to Home
            </Link>
          }
        />
      ) : (
        <ReviewForm key={id} data={data} />
      )}
    </div>
  );
}

function ReviewForm({ data }: { data: Data }) {
  // Keep the reviewed session revision pinned. A change in another tab must
  // be reviewed again before it can be included in the final transaction.
  const [original] = useState(data);
  const { session, version, log, submit, saving, error, stale, retry } = useWorkout(original);
  const [finishing, setFinishing] = useState(false);
  const [failure, setFailure] = useState("");
  const [conflict, setConflict] = useState(false);
  const pending = useRef(false);
  const navigate = useNavigate();
  const { state } = useLocation();
  const review = log.review ?? { note: "" };
  const plan = finishPlan(
    { ...session, log },
    original.version.next,
    latestSession(original.history.filter((h) => h.day <= session.day)),
  );
  const { working, status, preserve, defaultNext, selected, unfinished } = plan;
  const changed =
    stale ||
    conflict ||
    data.version.generation !== version.generation ||
    (!saving && !finishing && data.version.revision > version.revision);
  const valid = working.length > 0;

  function back() {
    navigate(`/workout/${session.id}`, { replace: true, state });
  }
  async function save() {
    if (pending.current || saving || changed || error || !valid) return;
    pending.current = true;
    setFinishing(true);
    setFailure("");
    try {
      await repository.finish(version, session);
      navigate("/", { replace: true });
    } catch (reason) {
      setFailure(writeError(reason));
      setConflict(reason instanceof StaleData);
      pending.current = false;
      setFinishing(false);
    }
  }
  const partial = status === "partial";
  return (
    <div className="grid gap-4">
      <WorkoutSummary session={session} plan={plan} />
      {!valid ? (
        <p role="alert">Complete at least one working set before saving.</p>
      ) : (
        <>
          <WorkoutResults
            session={session}
            plan={plan}
            history={data.history}
            library={data.version.library}
          />
          <Card className="grid gap-4">
            <label className="grid min-w-0 gap-2 font-semibold">
              Workout note (optional)
              <textarea
                className="w-full min-w-0 rounded-control border border-outline bg-canvas px-3 py-2 text-base font-normal"
                rows={3}
                value={review.note}
                disabled={finishing || changed}
                onChange={(event) =>
                  submit({ type: "review", value: { ...review, note: event.target.value } })
                }
              />
            </label>
            <label className="grid min-w-0 gap-2 font-semibold">
              Next workout
              <select
                className="w-full min-w-0 rounded-control border border-outline bg-canvas px-3 py-2"
                value={review.override ?? ""}
                disabled={finishing || changed}
                onChange={(event) =>
                  submit({
                    type: "review",
                    value: {
                      ...review,
                      override: slots.find((slot) => slot === event.target.value),
                    },
                  })
                }
              >
                <option value="">Default · {defaultNext ?? "Unselected"}</option>
                {slots.map((slot) => (
                  <option key={slot}>{slot}</option>
                ))}
              </select>
            </label>
            <p className="text-muted">
              {review.override
                ? `Next after saving · ${selected}`
                : preserve
                  ? "This workout keeps your current rotation unless you choose another slot."
                  : `Saving advances your rotation to ${selected}.`}
            </p>
            {status === "partial" &&
              session.source === "template" &&
              !review.override &&
              plan.following !== defaultNext && (
                <p className="text-label text-muted">
                  To advance from {session.snapshot.slot}, select {plan.following} above.
                </p>
              )}
            <p className="text-label text-muted">
              {error
                ? "Draft changes not saved"
                : saving
                  ? "Saving draft…"
                  : "Draft saved on this device"}
            </p>
          </Card>
          {partial && (
            <p>
              This partial workout will count toward attendance. Only logged sets will be saved.
            </p>
          )}
          {unfinished && (
            <p className="font-semibold">
              Unfinished inputs will be discarded on save. Go back to finish or check them.
            </p>
          )}
        </>
      )}
      {changed ? (
        <ErrorState
          title="This workout changed in another tab"
          description="Reopen the draft to check the latest entries before saving."
          action={<Button onClick={back}>Reopen workout</Button>}
        />
      ) : (
        <>
          {(error || failure) && (
            <p className="text-error" role="alert">
              {error || failure}
            </p>
          )}
          {error ? (
            <Button onClick={retry}>Retry draft save</Button>
          ) : (
            valid && (
              <Button disabled={saving || finishing} onClick={save}>
                {finishing
                  ? "Saving…"
                  : failure
                    ? "Retry save"
                    : partial
                      ? "Save partial workout"
                      : "Save workout"}
              </Button>
            )
          )}
          <Button variant="outline" disabled={saving || finishing || !!error} onClick={back}>
            Back to workout
          </Button>
        </>
      )}
    </div>
  );
}
