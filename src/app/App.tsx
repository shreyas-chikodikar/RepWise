import { lazy, Suspense, useLayoutEffect, useState, useRef } from "react";
import { Route, Routes, useLocation } from "react-router";
import { HomeRoute, type Preview } from "../features/home/HomeRoute";
import type { HomeExamples } from "../features/home/model";
import { LoadingState } from "../shared/Feedback";
import { destinations, Placeholder, Shell, UnknownRoute } from "./Shell";
import { Settings } from "../features/settings/Settings";
import { Review } from "../features/train/Review";
import { Training } from "../features/train/Training";

const ExerciseLibrary = lazy(() =>
  import("../features/library/ExerciseLibrary").then((module) => ({
    default: module.ExerciseLibrary,
  })),
);
const Styles = import.meta.env.DEV ? lazy(() => import("../dev/StylePreview")) : null;
const Components = import.meta.env.DEV ? lazy(() => import("../dev/ComponentPreview")) : null;

function RouteFocus() {
  const location = useLocation();
  const previous = useRef(location);
  useLayoutEffect(() => {
    const heading = document.querySelector("main h1");
    document.title = heading ? `${heading.textContent} · RepWise` : "RepWise";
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
          <LoadingState label="Loading preview…" />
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
          {destinations
            .filter((item) => item.path !== "/" && item.path !== "/train")
            .map((item) => (
              <Route key={item.path} path={item.path} element={<Placeholder item={item} />} />
            ))}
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
