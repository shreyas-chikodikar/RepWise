import { lazyScreen } from "./lazyScreen";
import { lazy, Suspense, useLayoutEffect, useState, useRef } from "react";
import { Route, Routes, useLocation } from "react-router";
import { HomeRoute, type Preview } from "../features/home/HomeRoute";
import type { HomeExamples } from "../features/home/model";
import { LoadingState } from "../shared/Feedback";
import { Shell, UnknownRoute } from "./Shell";
import { Settings } from "../features/settings/Settings";
import { Insights } from "../features/insights/Insights";
import { History } from "../features/history/History";

import { Training } from "../features/train/Training";

const Review = lazyScreen(
  async () => ({ default: (await import("../features/train/Review")).Review }),
  true,
);
const ExerciseLibrary = lazyScreen(
  async () => ({ default: (await import("../features/library/ExerciseLibrary")).ExerciseLibrary }),
  true,
);
const Styles = import.meta.env.DEV ? lazy(() => import("../dev/StylePreview")) : null;
const Components = import.meta.env.DEV ? lazy(() => import("../dev/ComponentPreview")) : null;

function RouteFocus() {
  const location = useLocation();
  const previous = useRef(location);
  useLayoutEffect(() => {
    const heading = document.querySelector("main h1");
    document.title = heading ? `${heading.textContent} · RepWise` : "RepWise";
    if (
      previous.current.pathname === "/history" &&
      location.pathname === "/history" &&
      previous.current.search !== location.search
    ) {
      previous.current = location;
      return;
    }
    if (previous.current.key !== location.key) {
      const returning =
        previous.current.pathname === "/settings" &&
        previous.current.state?.from === location.pathname;
      const target = returning ? document.querySelector('header a[href="/settings"]') : heading;
      if (target instanceof HTMLElement) target.focus({ preventScroll: true });
      window.scrollTo(0, 0);
      document.getElementById("main")?.scrollTo(0, 0);
    }
    previous.current = location;
  }, [location]);
  return null;
}

export function App({ examples }: { examples?: HomeExamples }) {
  const [preview, setPreview] = useState<Preview>({ sample: null });
  return (
    <Suspense
      fallback={
        <main className="safe-frame">
          <LoadingState label="Loading screen…" />
        </main>
      }
    >
      <Routes>
        <Route element={<Shell />}>
          <Route
            index
            element={<HomeRoute preview={preview} setPreview={setPreview} examples={examples} />}
          />
          <Route path="/train" element={<Training screen="list" />} />
          <Route path="/train/library" element={<ExerciseLibrary />} />
          <Route path="/train/templates" element={<Training screen="templates" />} />
          <Route path="/train/preview/:id" element={<Training screen="preview" />} />
          <Route path="/train/edit/:id" element={<Training screen="edit" />} />
          <Route path="/workout/:id/review" element={<Review />} />
          <Route path="/workout/:id" element={<Training screen="draft" />} />
          <Route path="/history" element={<History />} />
          <Route path="/history/:id" element={<History />} />
          <Route path="/insights" element={<Insights />} />
          <Route path="/insights/body" element={<Insights tab="Body" />} />
          <Route path="/insights/review" element={<Insights tab="AI review" />} />
          <Route
            path="/settings"
            element={<Settings previewActive={preview.sample?.session.state === "active"} />}
          />
          <Route path="*" element={<UnknownRoute />} />
        </Route>
        {Styles && <Route path="/dev/styles" element={<Styles />} />}
        {Components && <Route path="/dev/components" element={<Components />} />}
      </Routes>
      <RouteFocus />
    </Suspense>
  );
}
