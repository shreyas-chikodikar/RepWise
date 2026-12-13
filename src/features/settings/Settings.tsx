import download from "@material-symbols/svg-400/rounded/download.svg";
import offline from "@material-symbols/svg-400/rounded/offline_pin.svg";
import update from "@material-symbols/svg-400/rounded/update.svg";
import { useState, useSyncExternalStore } from "react";
import { downloadBackup, storageHelp } from "../../application/storage";
import { repository } from "../../data/repository";
import { applyUpdate, getStatus, retryOffline, subscribe } from "../../offline/client";
import { Button, Card, Icon } from "../../shared/Actions";

function Backup() {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  async function downloadFile() {
    setBusy(true);
    setNotice("");
    setError("");
    try {
      await downloadBackup(repository);
      setNotice("Download requested. Check your downloads for the JSON file.");
    } catch (reason) {
      setError(`Couldn’t create the export. ${storageHelp(reason)}`);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="grid gap-3">
      <h2 className="flex items-center gap-3 text-title">
        <span className="flex text-aqua">
          <Icon src={download} />
        </span>
        Local data
      </h2>
      <p>
        Clearing browser data can erase your workouts. Export a copy and keep it somewhere private.
      </p>
      <p className="text-muted">
        The JSON file includes all saved records on this device, including your next workout.
        Preview changes are excluded. Restore is still in development.
      </p>
      <Button className="mt-1" disabled={busy} onClick={downloadFile}>
        {busy ? "Preparing file…" : "Export JSON"}
      </Button>
      <p className="text-muted empty:hidden" role="status">
        {notice}
      </p>
      {error && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
    </Card>
  );
}

const labels = {
  development: "Development preview",
  checking: "Checking offline access…",
  ready: "Offline ready",
  unavailable: "Offline setup incomplete",
};

export function Settings({ previewActive }: { previewActive: boolean }) {
  const status = useSyncExternalStore(subscribe, getStatus, getStatus);
  return (
    <div className="mx-auto grid w-full max-w-xl gap-4">
      <h1 className="rounded-lg text-screen sm:text-value" tabIndex={-1}>
        Settings
      </h1>
      {status.update && (
        <Card elevated className="grid gap-3">
          <h2 className="flex items-center gap-3 text-title">
            <Icon src={update} />
            Update available
          </h2>
          <p>
            Updating reloads RepWise and clears temporary previews. Saved records stay on this
            device.
          </p>
          {previewActive && (
            <p className="text-warning">Discard your workout preview before updating.</p>
          )}
          {status.blocked && (
            <p role="alert" className="text-warning">
              {status.blocked}
            </p>
          )}
          <Button
            onClick={applyUpdate}
            disabled={status.busy || status.draft || previewActive || status.state === "checking"}
          >
            {status.busy ? "Updating…" : "Update and reload"}
          </Button>
        </Card>
      )}
      <Card className="grid gap-3">
        <h2 className="flex items-center gap-3 text-title">
          <span className="flex text-aqua">
            <Icon src={offline} />
          </span>
          Offline access
        </h2>
        <div role="status">
          <p className={status.state === "ready" ? "font-bold text-success" : "font-bold"}>
            {labels[status.state]}
          </p>
          <p className="mt-1 text-muted">
            {status.state === "development"
              ? "Open the production build to set up offline access. Local data and export work here too."
              : status.state === "ready"
                ? "App files are available and local storage passed its write check. You can reopen RepWise without a connection."
                : status.message}
          </p>
        </div>
        {status.state !== "development" && (
          <Button
            variant="outline"
            className="mt-1"
            disabled={status.state === "checking" || status.busy}
            onClick={retryOffline}
          >
            Check again
          </Button>
        )}
      </Card>
      <Backup />
    </div>
  );
}
