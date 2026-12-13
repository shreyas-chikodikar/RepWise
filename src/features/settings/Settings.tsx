import { lazyScreen } from "../../app/lazyScreen";
import offline from "@material-symbols/svg-400/rounded/offline_pin.svg";
import update from "@material-symbols/svg-400/rounded/update.svg";
import { Suspense, useSyncExternalStore } from "react";
import { LoadingState } from "../../shared/Feedback";
import { applyUpdate, getStatus, retryOffline, subscribe } from "../../offline/client";
import { Button, Card, Icon } from "../../shared/Actions";

const DataControls = lazyScreen(() => import("./DataControls"));
const labels = {
  development: "Development preview",
  checking: "Checking offline access…",
  ready: "Offline ready",
  unavailable: "Offline setup incomplete",
};

export function Settings({ previewActive }: { previewActive: boolean }) {
  const status = useSyncExternalStore(subscribe, getStatus, getStatus);
  return (
    <div className="@container mx-auto grid w-full max-w-5xl flex-none grid-cols-1 gap-4 [overflow-wrap:anywhere]">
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
      <Suspense fallback={<LoadingState label="Loading settings…" />}>
        <div className="grid grid-cols-1 gap-4 @min-[48rem]:grid-cols-2">
          <DataControls blocked={previewActive || status.busy} />
        </div>
      </Suspense>
    </div>
  );
}
