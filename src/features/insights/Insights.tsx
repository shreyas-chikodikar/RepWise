import { lazyScreen } from "../../app/lazyScreen";
import { Link } from "react-router";
import { Suspense } from "react";
import { LoadingState } from "../../shared/Feedback";

const TrainingInsights = lazyScreen(() => import("./TrainingInsights"));

const BodyInsights = lazyScreen(() => import("../body/BodyInsights"));

const ManualReview = lazyScreen(() => import("../coaching/ManualReview"));
const tabs = [
  { name: "Training", path: "/insights", component: TrainingInsights },
  { name: "Body", path: "/insights/body", component: BodyInsights },
  { name: "AI review", path: "/insights/review", component: ManualReview },
] as const;
export function Insights({ tab = "Training" }: { tab?: (typeof tabs)[number]["name"] }) {
  const Panel = tabs.find((t) => t.name === tab)?.component ?? TrainingInsights;
  return (
    <div className="@container mx-auto w-full max-w-5xl flex-none">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h1 className="rounded-lg text-screen" tabIndex={-1}>
          Insights
        </h1>
        <nav aria-label="Insights" className="flex flex-wrap gap-1 rounded-control bg-surface p-1">
          {tabs.map(({ name, path }) => (
            <Link
              key={name}
              to={path}
              aria-current={tab === name ? "location" : undefined}
              className="inline-flex min-h-touch items-center justify-center rounded-xl px-3 font-semibold text-muted hover:bg-raised aria-[current=location]:bg-selected aria-[current=location]:text-aqua"
            >
              {name}
            </Link>
          ))}
        </nav>
      </div>
      <Suspense fallback={<LoadingState label="Opening insights…" />}>
        <Panel />
      </Suspense>
    </div>
  );
}
