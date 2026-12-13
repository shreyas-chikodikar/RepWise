import { useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { storageHelp } from "../../application/storage";
import type { Session, Version } from "../../data/database";
import { repository, StaleData } from "../../data/repository";
import type { StartPlan } from "../../domain/plan";
import { Button } from "../../shared/Actions";
import { Overlay } from "../../shared/Overlay";
import { localDay } from "../home/model";

export function writeError(error: unknown) {
  return error instanceof StaleData
    ? "This workout changed in another tab. Reopen it before trying again."
    : `Couldn’t save changes. ${storageHelp(error)}`;
}

export function useStart(version: Version) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  function resume(session: Session) {
    navigate(`/workout/${session.id}`, {
      replace: pathname.startsWith("/train/"),
      state: { from: pathname === "/" ? "/" : "/train" },
    });
  }
  async function start(plan?: StartPlan) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const session = await repository.claimDraft(
        version,
        localDay(new Date()),
        Intl.DateTimeFormat().resolvedOptions().timeZone,
        plan,
      );
      resume(session);
    } catch (reason) {
      setError(writeError(reason));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return { start, resume, busy, error };
}

export function Discard({
  session,
  version,
  after,
}: {
  session: Session;
  version: Version;
  after?: () => void;
}) {
  const [target, setTarget] = useState<{ session: Session; version: Version }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function dismiss() {
    if (!busy) {
      setTarget(undefined);
      setError("");
    }
  }
  async function confirm() {
    if (!target || busy) return;
    setBusy(true);
    try {
      await repository.discard(target.version, target.session);
      setTarget(undefined);
      after?.();
    } catch (reason) {
      setError(writeError(reason));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="w-full rounded-control font-medium text-error hover:bg-raised"
        onClick={() => setTarget({ session, version })}
      >
        Discard workout
      </button>
      {target && (
        <Overlay title="Discard workout?" onDismiss={dismiss}>
          <p className="text-muted">
            This removes the saved{" "}
            {target.session.snapshot.slot === "Empty workout"
              ? "custom"
              : target.session.snapshot.slot}{" "}
            draft from this device. Your rotation and templates stay the same.
          </p>
          {error && (
            <p className="mt-3 text-error" role="alert">
              {error}
            </p>
          )}
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <Button variant="outline" disabled={busy} onClick={dismiss}>
              Cancel
            </Button>
            <Button disabled={busy} onClick={confirm}>
              Discard
            </Button>
          </div>
        </Overlay>
      )}
    </>
  );
}
