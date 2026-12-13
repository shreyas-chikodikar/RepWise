import { useEffect, useRef, useState } from "react";
import type { Session, Version } from "../../data/database";
import { repository, StaleData } from "../../data/repository";
import { type Action, type Edit, editLog, initialLog, isEdit } from "../../domain/log";
import { writeError } from "./session";

interface Saved {
  session: Session;
  version: Version;
}
interface Pending {
  base: Saved;
  edit?: Edit;
  action?: Action;
  running: boolean;
}
interface View {
  saved: Saved;
  edit?: Edit;
  busy?: boolean;
  saving?: boolean;
  error?: string;
  stale?: boolean;
}

export function useWorkout(observed: Saved) {
  const [view, show] = useState<View>({ saved: observed });
  const pending = useRef<Pending | null>(null);
  // A new keyboard event can arrive after commit but before React renders it.
  const committed = useRef(observed);
  const lastCommand = useRef(0);
  const saved =
    view.saving || view.error || view.saved.version.revision > observed.version.revision
      ? view.saved
      : observed;
  const { session } = saved;
  const stored = session.log ?? initialLog;
  const log = view.edit
    ? editLog(session.snapshot, stored, session.completedWorkingSets, view.edit)
    : stored;

  useEffect(() => {
    if (!view.saving && !view.error) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [view.saving, view.error]);

  // Only the latest raw input needs writing. A command waits for those inputs to
  // commit, then runs against that exact revision. Never advance optimistically.
  async function flush(job: Pending) {
    show({ saved: job.base, edit: job.edit, busy: !!job.action, saving: true });
    if (job.running) return;
    job.running = true;
    try {
      while (job.edit || job.action) {
        const operation = job.edit ?? job.action;
        if (!operation) break;
        job.base = await repository.writeLog(job.base.version, job.base.session, operation);
        if (operation === job.edit) job.edit = undefined;
        if (operation === job.action) {
          lastCommand.current = job.base.session.revision;
          job.action = undefined;
        }
      }
      committed.current = job.base;
      pending.current = null;
      show({ saved: job.base });
    } catch (reason) {
      job.running = false;
      show({
        saved: job.base,
        edit: job.edit,
        error: writeError(reason),
        stale: reason instanceof StaleData,
      });
    }
  }
  function submit(operation: Edit | Action) {
    const base =
      committed.current.version.revision > saved.version.revision ? committed.current : saved;
    if (lastCommand.current > session.revision) return;
    const job = pending.current ?? { base, running: false };
    if (job.running && job.action) return;
    pending.current = job;
    if (!isEdit(operation)) job.action = operation;
    else {
      job.edit = operation;
      job.action = undefined;
    }
    void flush(job);
  }
  function retry() {
    if (pending.current && !pending.current.running) void flush(pending.current);
  }
  return {
    ...saved,
    log,
    submit,
    retry,
    error: view.error,
    stale: view.stale,
    saving: view.saving,
    busy: view.busy,
  };
}
