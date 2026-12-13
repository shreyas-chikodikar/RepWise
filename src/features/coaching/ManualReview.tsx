import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useRef, useState } from "react";
import { download, storageHelp } from "../../application/storage";
import { repository, StaleData } from "../../data/repository";
import { readingDate, validDay } from "../../domain/body";
import {
  adherenceOptions,
  parseReply,
  ReviewError,
  reviews,
  type Request,
  type Reply,
  type Ticket,
} from "../../domain/coaching";
import { localDay, offsetDay } from "../../domain/dates";
import { catalogue } from "../../domain/library";
import { type Input, reviewExport, pendingValid } from "../../domain/reviewExport";
import { Button, Card } from "../../shared/Actions";
import { ErrorState, LoadingState } from "../../shared/Feedback";
import { Field } from "../../shared/Fields";
import { useToday } from "../../shared/useToday";
import { type Commit, Comparison, History } from "./Decisions";
import { TargetCard } from "./Targets";

const control = "min-h-touch w-full min-w-0 rounded-control border border-outline bg-canvas p-2";
type Props = { data: Input; commit: Commit; busy: boolean };

function Prepare({ data, commit, busy }: Props) {
  const today = localDay(useToday());
  const prior = data.state.coaching?.pending;
  const last = data.state.coaching?.history.at(-1);
  const [kind, setKind] = useState<Request["kind"]>(prior?.kind ?? "Weekly training");
  const [end, setEnd] = useState(prior?.endDate ?? today);
  const startFor = (k: Request["kind"], date: string) =>
    localDay(offsetDay(new Date(`${date}T12:00`), 1 - reviews[k]));
  const [start, setStart] = useState(prior?.startDate ?? startFor(kind, today));
  const [adherence, setAdherence] = useState<Request["adherence"]>(prior?.adherence ?? "Unknown");
  const [exercise, choose] = useState(prior?.exerciseId ?? "");
  const [profile, edit] = useState(prior?.profile ?? "");
  const [error, fail] = useState("");
  const plateau = kind === "Exercise plateau";
  const valid = validDay(start, today) && validDay(end, today) && start <= end;
  async function prepare() {
    fail("");
    try {
      await commit(
        {
          type: "prepare",
          request: {
            kind,
            startDate: start,
            endDate: end,
            adherence,
            exerciseId: plateau ? exercise : null,
            profile: profile.trim(),
          },
        },
        data.state,
      );
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return (
    <Card className="mt-3 grid grid-cols-1 gap-4">
      <h2 className="text-title">Prepare a ChatGPT review</h2>
      <p className="text-muted">
        Choose what to review, check the export and share it manually. RepWise never sends data to
        ChatGPT.
      </p>
      <div className="grid grid-cols-1 items-end gap-4 @min-[42rem]:grid-cols-2">
        <label className="grid min-w-0 grid-cols-1 gap-2">
          Review type
          <select
            className={control}
            value={kind}
            onChange={(e) => {
              const next = e.target.value as Request["kind"];
              setKind(next);
              if (validDay(end, today)) setStart(startFor(next, end));
            }}
          >
            {Object.keys(reviews).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label className="grid min-w-0 grid-cols-1 gap-2">
          How closely did you follow the targets?
          <select
            className={control}
            value={adherence}
            onChange={(e) => setAdherence(e.target.value as Request["adherence"])}
          >
            {adherenceOptions.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        {plateau && (
          <label className="grid min-w-0 grid-cols-1 gap-2">
            Exercise to review
            <select className={control} value={exercise} onChange={(e) => choose(e.target.value)}>
              <option value="">Choose an exercise</option>
              {catalogue(data.state.library).map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <Field
          type="date"
          className="min-w-0"
          label="Start date"
          max={today}
          value={start}
          onChange={(e) => setStart(e.target.value)}
        />
        <Field
          type="date"
          className="min-w-0"
          label="End date"
          max={today}
          value={end}
          onChange={(e) => setEnd(e.target.value)}
        />
      </div>
      {!valid && (
        <p className="text-error" role="alert">
          Choose a valid range ending today or earlier.
        </p>
      )}
      <Field
        label="Personal context (optional)"
        maxLength={500}
        value={profile}
        onChange={(e) => edit(e.target.value)}
        hint="Include only details you want to share, such as activity, dietary preferences or equipment limits."
      />
      <p className="text-label text-muted">
        Includes saved sets, exercise and equipment names, recovery, weigh-ins, targets and prior
        advice. Excludes open workouts and record notes.
      </p>
      {!prior && last && !last.decision && (
        <p className="text-warning">
          Starting a new review keeps the last advice in history and closes its target decision.
        </p>
      )}
      {prior && (
        <p className="text-warning">
          A new preview replaces the last export ID. Replies to the previous export will expire.
        </p>
      )}
      {error && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
      <Button disabled={busy || !valid || (plateau && !exercise)} onClick={prepare}>
        Preview export
      </Button>
    </Card>
  );
}

function Exchange({
  data,
  ticket,
  commit,
  busy,
  restart,
}: Props & { ticket: Ticket; restart: () => void }) {
  const { prompt, data: payload } = useMemo(() => reviewExport(data, ticket), [data, ticket]);
  const json = useMemo(() => JSON.stringify(payload, null, 2), [payload]);
  const [message, notify] = useState("");
  const [source, setSource] = useState("");
  const [reply, show] = useState<Reply>();
  const [error, fail] = useState("");
  const [fallback, copyManually] = useState("");
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      notify("Copied. Paste this into ChatGPT when you’re ready.");
      copyManually("");
    } catch {
      copyManually(text);
      notify("Clipboard unavailable. Select and copy the text below.");
    }
  }
  function validate() {
    fail("");
    try {
      show(parseReply(source, ticket, payload.dailyTargets, payload.evidence));
    } catch (e) {
      fail((e as Error).message);
    }
  }
  async function save() {
    fail("");
    try {
      await commit({ type: "save", source }, data.state);
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return (
    <div className="mt-3 grid grid-cols-1 items-start gap-3 @min-[49rem]:grid-cols-2">
      <Card className="grid grid-cols-1 gap-3">
        <h2 className="text-title">Export preview</h2>
        <p className="font-semibold">
          {ticket.kind}
          {payload.exercise && ` · ${payload.exercise}`}
        </p>
        <p className="text-label text-muted">
          {readingDate(ticket.startDate)} – {readingDate(ticket.endDate)}
        </p>
        <p className="rounded-control bg-selected p-3 font-semibold text-aqua">
          {payload.evidence.coverage}
        </p>
        <p className="text-label text-muted">Export ID · {ticket.exportId}</p>
        <p>Check the full contents before sharing. Changes to local records expire this export.</p>
        <details>
          <summary className="min-h-touch cursor-pointer py-3 font-semibold text-aqua">
            Prompt and reply format
          </summary>
          <textarea
            className={control}
            aria-label="Review prompt"
            readOnly
            rows={10}
            value={prompt}
          />
        </details>
        <details>
          <summary className="min-h-touch cursor-pointer py-3 font-semibold text-aqua">
            Full review data
          </summary>
          <textarea
            className={control}
            aria-label="Review data JSON"
            readOnly
            rows={12}
            value={json}
          />
        </details>
        <Button onClick={() => copy(`${prompt}\n\nRepWise data\n${json}`)}>
          Copy prompt and data
        </Button>
        <div className="flex flex-wrap gap-2">
          <Button className="grow" variant="outline" onClick={() => copy(prompt)}>
            Copy prompt
          </Button>
          <Button
            className="grow"
            variant="outline"
            onClick={() =>
              download(json, "application/json", `RepWise-review-${ticket.exportId}.json`)
            }
          >
            Download review JSON
          </Button>
        </div>
        <p role="status" className="text-aqua empty:hidden">
          {message}
        </p>
        {fallback && (
          <textarea
            className={control}
            aria-label="Text to copy"
            readOnly
            onFocus={(e) => e.target.select()}
            value={fallback}
            rows={5}
          />
        )}
        <p className="text-label text-muted">
          For longer histories, copy the prompt and attach the review JSON. Only Settings exports a
          full backup.
        </p>
        <Button variant="secondary" onClick={restart}>
          Prepare another review
        </Button>
      </Card>
      <Card className="grid grid-cols-1 gap-3">
        <h2 className="text-title">Check the reply</h2>
        {reply ? (
          <Button
            disabled={busy}
            variant="outline"
            onClick={() => {
              show(undefined);
              fail("");
            }}
          >
            Edit reply JSON
          </Button>
        ) : (
          <>
            <label className="grid grid-cols-1 gap-2">
              Paste reply JSON
              <textarea
                className={control}
                spellCheck={false}
                rows={6}
                value={source}
                disabled={busy}
                onChange={(e) => {
                  setSource(e.target.value);
                  show(undefined);
                  fail("");
                }}
              />
            </label>
            <Button onClick={validate} disabled={!source.trim() || busy}>
              Validate reply
            </Button>
          </>
        )}
        {error && (
          <p role="alert" className="text-error">
            {error}
          </p>
        )}
        {reply && (
          <>
            <p role="status" className="text-success">
              Format and references match. Check the reasoning against your records.
            </p>
            <Comparison
              before={payload.dailyTargets}
              reply={reply}
              evidence={payload.evidence}
              limitedCoverage={payload.limitedCoverage}
            />
            <p className="text-label text-muted">
              Saving advice keeps your targets and templates unchanged. You can decide on individual
              changes afterwards.
            </p>
            <Button onClick={save} disabled={busy}>
              Save advice only
            </Button>
          </>
        )}
      </Card>
    </div>
  );
}

function Dashboard({ data }: { data: Input }) {
  const { state } = data;
  const coaching = state.coaching;
  const ticket = pendingValid(data);
  const [editing, edit] = useState(false);
  const [message, notify] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const heading = useRef<HTMLDivElement>(null);
  const commit: Commit = async (action, version) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await repository.updateReview(version, action);
      edit(false);
      notify(
        action.type === "save"
          ? "Advice saved. Daily targets are unchanged."
          : action.type === "decide"
            ? "Decision saved in target history."
            : "Preview prepared. Nothing has been shared.",
      );
      heading.current?.focus();
    } catch (e) {
      throw new Error(
        e instanceof ReviewError
          ? e.message
          : e instanceof StaleData
            ? "Data changed. Review the latest information before trying again."
            : storageHelp(e),
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const props = { data, commit, busy };
  const items = coaching?.history ?? [];
  const latest = items.at(-1);
  const openForm = editing || (!ticket && (!latest || !!latest.decision || !!coaching?.pending));
  return (
    <div className="[overflow-wrap:anywhere]">
      <TargetCard coaching={coaching} />
      <div tabIndex={-1} className="rounded-control" ref={heading}>
        <p role="status" className="mt-3 text-success empty:hidden">
          {message}
        </p>
      </div>
      {coaching?.pending && !ticket && (
        <p className="mt-3 text-warning" role="alert">
          The export is stale. Local data changed. Prepare a new preview before using a reply.
        </p>
      )}
      {openForm ? (
        <Prepare {...props} />
      ) : ticket ? (
        <Exchange key={ticket.exportId} {...props} ticket={ticket} restart={() => edit(true)} />
      ) : null}
      {editing && (
        <Button className="mt-2" variant="outline" onClick={() => edit(false)}>
          Cancel
        </Button>
      )}
      {!ticket && !openForm && (
        <Button className="mt-3" onClick={() => edit(true)}>
          Prepare another review
        </Button>
      )}
      <History
        items={items}
        active={!!coaching?.pending}
        version={state}
        commit={commit}
        busy={busy}
      />
    </div>
  );
}

export default function ManualReview() {
  const [retry, refresh] = useState(0);
  const data = useLiveQuery(() => repository.readHome().catch(() => null), [retry]);
  if (data === undefined) return <LoadingState label="Opening reviews…" />;
  if (!data)
    return (
      <ErrorState
        title="Can’t open local reviews"
        action={<Button onClick={() => refresh(retry + 1)}>Retry</Button>}
      />
    );
  return <Dashboard key={data.state.generation} data={data} />;
}
