import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { expect, test } from "vitest";
import { App } from "./App";

function renderRoute(path: string) {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

test.each([
  ["/", "Home"],
  ["/train", "Train"],
  ["/history", "History"],
  ["/insights", "Insights"],
  ["/insights/body", "Insights"],
  ["/insights/review", "Insights"],
  ["/settings", "Settings"],
])("%s renders %s with the correct navigation state", (path, title) => {
  const markup = renderRoute(path);
  expect(markup).toContain(`>${title}</h1>`);
  expect(markup.match(/aria-current="page"/g) ?? []).toHaveLength(path === "/settings" ? 0 : 1);
  expect(markup).toContain('aria-label="Primary"');
});

test("unknown paths have a way home", () => {
  const markup = renderRoute("/missing");
  expect(markup).toContain("Page not found");
  expect(markup).toContain("Go to Home");
});
