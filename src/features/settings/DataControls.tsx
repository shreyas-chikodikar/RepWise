import downloadIcon from "@material-symbols/svg-400/rounded/download.svg";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import { downloadCsv } from "../../application/analysisCsv";
import { downloadBackup, storageHelp } from "../../application/storage";
import { currentTargets } from "../../domain/coaching";
import { InvalidBackup, parseBackup, restoreChanges } from "../../data/backup";
import type { Control, Version } from "../../data/database";
import { repository, StaleData } from "../../data/repository";
import { readingDate } from "../../domain/body";
import { localDay } from "../../domain/dates";
import { reminderDue } from "../../domain/preferences";
import { Button, Card, Icon } from "../../shared/Actions";
import { ErrorState, LoadingState } from "../../shared/Feedback";
import { Field } from "../../shared/Fields";
import { Overlay } from "../../shared/Overlay";
import { useToday } from "../../shared/useToday";
import { Preferences } from "./Preferences";

type Data = Awaited<ReturnType<typeof repository.readSettings>>;
type Preview = { local: Data } & (
  | {
      kind: "restore";
      source: string;
      file: Awaited<ReturnType<typeof parseBackup>>;
      changes: ReturnType<typeof restoreChanges>;
    }
  | { kind: "reset" }
);
function summary(state: Control, counts: Data["counts"]) {
  const { calories, protein, fat } = currentTargets(state.coaching);
  return [
    ["Saved workouts", counts.sessions - Number(!!state.openSessionId)],
    ["Open workout", state.openSessionId ? "Yes" : "No"],
    ["Weigh-ins", counts.measurements],
    ["Saved reviews", state.coaching?.history.length ?? 0],
    ["Template revisions", counts.templates],
    ["Custom exercises", state.library?.custom.length ?? 0],
    [
      "Equipment setups",
      Object.values(state.library?.preferences ?? {}).reduce(
        (n, p) => n + (p.setups?.length ?? 0),
        0,
      ),
    ],
    ["Next workout", state.next ?? "Unselected"],
    ["Weekly goal", state.weeklyGoal],
    ["Calories", `${calories.min}–${calories.max} kcal`],
    ["Protein", `${protein.min}–${protein.max} g`],
    ["Fat", `${fat.min}–${fat.max} g`],
  ] as const;
}

function Confirm({ preview, close }: { preview: Preview; close: (message?: string) => void }) {
  const { local } = preview;
  const [phrase, setPhrase] = useState("");
  const [error, fail] = useState("");
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const file = preview.kind === "restore" ? preview.file : undefined;
  const incoming = file?.records.control[0];
  const details = incoming && file ? summary(incoming, file.counts) : undefined;
  const word = file ? "RESTORE" : "RESET";
  async function apply() {
    if (lock.current || phrase !== word) return;
    lock.current = true;
    setSaving(true);
    fail("");
    try {
      if (preview.kind === "restore") await repository.restore(local.state, preview.source);
      else await repository.reset(local.state);
      close(
        file
          ? "Backup restored on this device."
          : "Local records cleared. The original programme is ready.",
      );
    } catch (e) {
      fail(
        e instanceof StaleData
          ? "Local data changed. Cancel and start again to review the latest records."
          : `Nothing was replaced. ${e instanceof InvalidBackup ? e.message : storageHelp(e)}`,
      );
      lock.current = false;
      setSaving(false);
    }
  }
  return (
    <Overlay
      title={file ? "Restore preview" : "Reset local data"}
      onDismiss={() => {
        if (!lock.current) close();
      }}
    >
      <div className="grid grid-cols-1 gap-3 [overflow-wrap:anywhere]">
        {file && (
          <div className="text-label text-muted">
            <p>
              Exported {new Date(file.exportedAt).toLocaleString("en-GB")} · Format{" "}
              {file.formatVersion} · Schema {file.schemaVersion}
            </p>
            <p>{file.checksum ? "Checksum verified" : "Older file without a checksum"}</p>
          </div>
        )}
        <p className="text-warning">
          {file
            ? "This file will replace all local records and preferences."
            : "This erases workouts, weigh-ins, reviews, target history, equipment, preferences and template edits on this device. The four original templates will return."}{" "}
          Export JSON first to keep a copy.
        </p>
        {preview.kind === "restore" && (
          <section className="grid gap-1 text-label">
            <h3>Changes after restore</h3>
            {Object.entries(preview.changes).map(([name, diff]) =>
              diff.added || diff.changed || diff.removed ? (
                <p key={name}>
                  {name} · {diff.added} added · {diff.changed} changed · {diff.removed} removed
                </p>
              ) : null,
            )}
            <p className="text-muted">
              Only differences are listed. The file also replaces your preferences and pending
              review.
            </p>
          </section>
        )}
        <dl className="grid gap-1 text-label">
          {summary(local.state, local.counts).map(([label, value], i) => (
            <div
              key={label}
              className="flex flex-wrap justify-between gap-x-3 border-b border-divider pb-1.5"
            >
              <dt className="font-semibold">{label}</dt>
              <dd className="flex flex-wrap gap-x-3">
                <span className="text-muted">Local · {value}</span>
                {details && <span className="text-aqua">File · {details[i]?.[1]}</span>}
              </dd>
            </div>
          ))}
        </dl>
        <Field
          label={`Type ${word} to confirm`}
          autoCapitalize="characters"
          value={phrase}
          autoComplete="off"
          onChange={(e) => setPhrase(e.target.value)}
          disabled={saving}
        />
        {error && (
          <p className="text-error" role="alert">
            {error}
          </p>
        )}
        <Button disabled={saving || phrase !== word} onClick={apply}>
          {file ? "Replace local data" : "Erase local data"}
        </Button>
        <Button variant="outline" disabled={saving} onClick={() => close()}>
          Cancel
        </Button>
      </div>
    </Overlay>
  );
}

function Files({ data, blocked }: { data: Data; blocked: boolean }) {
  const { state, counts } = data;
  const [preview, show] = useState<Preview>();
  const [pending, mark] = useState<{ version: Version; day: string }>();
  const [notice, notify] = useState("");
  const [error, fail] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const today = useToday();
  const heading = useRef<HTMLHeadingElement>(null);
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === "#backup") {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "start" });
    }
  }, [hash]);
  const disabled = blocked || !!state.openSessionId;
  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    fail("");
    notify("");
    try {
      await action();
    } catch (e) {
      if (e instanceof StaleData) mark(undefined);
      fail(
        e instanceof InvalidBackup
          ? e.message
          : e instanceof StaleData
            ? "Data has changed. Export a fresh backup."
            : storageHelp(e),
      );
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  async function exportJson() {
    mark(undefined);
    const backup = await downloadBackup(repository);
    const version = backup.records.control[0];
    if (version) mark({ version, day: localDay(new Date(backup.exportedAt)) });
    notify("Download requested. Check your downloads for the JSON file.");
  }
  async function confirm() {
    if (!pending) return;
    await repository.confirmBackup(pending.version, pending.day);
    mark(undefined);
    notify("Backup date confirmed.");
  }
  async function inspect(file: File) {
    if (disabled) return;
    mark(undefined);
    const source = await file.text();
    const parsed = await parseBackup(source);
    const { records } = await repository.snapshot();
    const current = records.control[0];
    if (current?.generation !== state.generation || current.revision !== state.revision)
      throw new StaleData();
    show({
      kind: "restore",
      file: parsed,
      source,
      local: data,
      changes: restoreChanges(records, parsed.records),
    });
  }
  return (
    <>
      <Card className="grid grid-cols-1 gap-3">
        <h2 ref={heading} tabIndex={-1} id="backup" className="flex items-center gap-2 text-title">
          <span className="flex text-aqua">
            <Icon src={downloadIcon} />
          </span>
          Backup & restore
        </h2>
        <p>
          RepWise keeps records in this browser. Clearing site data or losing the device can erase
          them.
        </p>
        <p className="text-label text-muted">
          JSON includes all saved data, preferences and any open workout. Files are unencrypted.
          Keep a private copy outside this device.
        </p>
        <div className="rounded-control bg-canvas p-3">
          <p className="font-semibold">
            {state.backupDay
              ? `Last confirmed · ${readingDate(state.backupDay)}`
              : "No confirmed backup"}
          </p>
          {state.revision > 0 && reminderDue(state, today) && (
            <p className="text-aqua">Backup due</p>
          )}
        </div>
        <Button disabled={busy} onClick={() => run(exportJson)}>
          Export JSON
        </Button>
        {pending && (
          <Button disabled={busy} variant="outline" onClick={() => run(confirm)}>
            Confirm I saved the file
          </Button>
        )}
        <p className="text-label text-success empty:hidden" role="status">
          {notice}
        </p>
        {error && (
          <p role="alert" className="text-error">
            {error}
          </p>
        )}
        <label className="grid min-w-0 grid-cols-1 gap-2 font-semibold">
          Restore JSON
          <input
            className="min-h-touch w-full min-w-0 rounded-control bg-canvas text-label file:mr-2 file:min-h-touch file:rounded-control file:bg-selected file:px-3 file:text-aqua"
            type="file"
            accept=".json,application/json"
            disabled={disabled || busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void run(() => inspect(file));
            }}
          />
        </label>
        <p className="text-label text-muted">
          Review a file before replacing local data. Only restore a backup you trust.
        </p>
        {disabled && (
          <p className="text-warning">
            Finish or discard the open workout or preview before restoring or resetting.
          </p>
        )}
      </Card>
      <Card className="grid grid-cols-1 gap-3">
        <h2 className="text-title">Analysis CSV</h2>
        <p className="text-muted">
          Use these files in a spreadsheet. Sets include saved workouts and warm-ups. Drafts are
          excluded. Only JSON can restore your data.
        </p>
        <div className="flex flex-wrap gap-2">
          {(["sets", "weight"] as const).map((kind) => (
            <Button
              key={kind}
              className="grow"
              variant="outline"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  mark(undefined);
                  await downloadCsv(repository, kind);
                  notify("CSV download requested.");
                })
              }
            >
              {kind === "sets" ? "Export sets CSV" : "Export weight CSV"}
            </Button>
          ))}
        </div>
      </Card>
      <Card className="grid grid-cols-1 gap-3">
        <h2 className="text-title">Local data</h2>
        <p className="text-muted">
          {counts.sessions - Number(!!state.openSessionId)}{" "}
          {counts.sessions - Number(!!state.openSessionId) === 1
            ? "saved workout"
            : "saved workouts"}{" "}
          · {counts.measurements} {counts.measurements === 1 ? "weigh-in" : "weigh-ins"}
        </p>
        <Button
          variant="outline"
          disabled={busy || disabled}
          onClick={() => {
            mark(undefined);
            notify("");
            fail("");
            show({ kind: "reset", local: data });
          }}
        >
          Reset local data
        </Button>
      </Card>
      {preview && (
        <Confirm
          preview={preview}
          close={(message) => {
            show(undefined);
            notify(message ?? "");
          }}
        />
      )}
    </>
  );
}

export default function DataControls({ blocked }: { blocked: boolean }) {
  const [refresh, retry] = useState(0);
  const data = useLiveQuery(() => repository.readSettings().catch(() => null), [refresh]);
  if (data === undefined) return <LoadingState label="Opening local settings…" />;
  if (!data)
    return (
      <ErrorState
        title="Can’t open local settings"
        description="Allow browser storage and try again. Your records haven’t been reset."
        action={<Button onClick={() => retry(refresh + 1)}>Retry</Button>}
      />
    );
  return (
    <>
      <div className="grid min-w-0 grid-cols-1 content-start gap-4">
        <Preferences state={data.state} />
      </div>
      <div className="grid min-w-0 grid-cols-1 content-start gap-4">
        <Files data={data} blocked={blocked} />
      </div>
    </>
  );
}
