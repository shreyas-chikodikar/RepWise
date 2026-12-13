import { lazyScreen } from "../../app/lazyScreen";
import back from "@material-symbols/svg-400/rounded/arrow_back.svg";
import chevron from "@material-symbols/svg-400/rounded/chevron_right.svg";
import { Suspense } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { Icon, iconAction } from "../../shared/Actions";
import { LoadingState } from "../../shared/Feedback";
const HistoryContent = lazyScreen(() => import("./HistoryContent"));

export function History() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const search = params.size ? `?${params.toString()}` : "";
  return (
    <div
      className={
        id ? "train-page mx-auto w-full max-w-2xl" : "@container mx-auto w-full max-w-5xl flex-none"
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-x-2">
        {id && (
          <Link
            aria-label="Back to History"
            className={iconAction}
            to={`/history${search}`}
            replace
          >
            <Icon src={back} />
          </Link>
        )}
        <h1 className="rounded-lg text-screen" tabIndex={-1}>
          {id ? "Saved workout" : "History"}
        </h1>
        {!id && (
          <Link
            className="ml-auto inline-flex min-h-touch items-center gap-1 rounded-control font-semibold text-aqua"
            to="/train/library"
            state={{ from: "/history", search }}
          >
            Exercises <Icon src={chevron} size={20} />
          </Link>
        )}
      </div>
      <Suspense fallback={<LoadingState label="Opening history…" />}>
        <HistoryContent id={id} />
      </Suspense>
      {import.meta.env.DEV && !id && (
        <Link
          className="mt-4 inline-flex min-h-touch items-center text-aqua underline"
          to="/dev/components"
        >
          Component preview
        </Link>
      )}
    </div>
  );
}
