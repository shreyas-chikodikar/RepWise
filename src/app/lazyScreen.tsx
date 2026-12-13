import { lazy, useState, type ComponentType } from "react";
import { Link } from "react-router";
import { getStatus, retryOffline } from "../offline/client";
import { Button, Card } from "../shared/Actions";

function MissingScreen({ fullPage }: { fullPage: boolean }) {
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState("");
  const Heading = fullPage ? "h1" : "h2";

  async function retry() {
    setChecking(true);
    await retryOffline();
    const status = getStatus();
    // Failed module imports stay rejected for the lifetime of this document.
    if (status.state === "ready" || status.state === "development") {
      window.location.reload();
      return;
    }
    setMessage(status.message || "Still unavailable. Reconnect and try again.");
    setChecking(false);
  }

  return (
    <Card className="mx-auto grid w-full max-w-md gap-4">
      <div role="alert">
        <Heading tabIndex={-1} className="text-title">
          Couldn’t load this screen
        </Heading>
        <p className="mt-2 text-muted">
          Reconnect and retry to download missing app files and reload this page. Keep your
          browser’s site data to protect saved workouts.
        </p>
      </div>
      <Button disabled={checking} onClick={retry}>
        {checking ? "Checking files…" : "Retry loading"}
      </Button>
      <Link
        className="inline-flex min-h-touch items-center justify-center font-bold text-aqua"
        to="/"
      >
        Go to Home
      </Link>
      <p role="status" className="empty:hidden">
        {message}
      </p>
    </Card>
  );
}

// A failed import must leave the shell and access to saved drafts intact.
export function lazyScreen<P>(
  load: () => Promise<{ default: ComponentType<P> }>,
  fullPage = false,
) {
  return lazy(() => load().catch(() => ({ default: () => <MissingScreen fullPage={fullPage} /> })));
}
