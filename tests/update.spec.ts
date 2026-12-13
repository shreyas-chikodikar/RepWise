import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { expect } from "@playwright/test";
import { checkAccessibility, screenshot, test } from "./browser";

// Serve a second, identifiable release on a disposable loopback origin.
// Do not mutate dist or the database of a running development server.
async function releases() {
  const upstream = "http://127.0.0.1:4174";
  const html = await (await fetch(`${upstream}/index.html`)).text();
  const next = html.replace("<head>", '<head><meta name="release" content="next">');
  const integrity = (text: string) => createHash("sha256").update(text).digest("base64");
  let updated = false;
  const server = createServer(async (request, response) => {
    const path = request.url ?? "/";
    const remote = await fetch(upstream + path);
    response.setHeader(
      "content-type",
      remote.headers.get("content-type") ?? "application/octet-stream",
    );
    response.setHeader("cache-control", "no-store");
    const bytes = Buffer.from(await remote.arrayBuffer());
    if (updated && path === "/sw.js") {
      response.end(bytes.toString().replace(integrity(html), integrity(next)));
    } else if (updated && bytes.toString() === html) response.end(next);
    else response.end(bytes);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing port");
  return {
    url: `http://127.0.0.1:${address.port}`,
    stage: () => {
      updated = true;
    },
    close: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}

test("a staged update respects draft ownership, other tabs and explicit consent", async ({
  page,
  context,
}) => {
  test.setTimeout(60000);
  const release = await releases();
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(release.url);
    await page.getByRole("radio", { name: /Lower B/ }).check();
    await page.getByRole("button", { name: "Save next workout" }).click();
    await expect(page.getByRole("button", { name: /Lower B, change/ })).toBeVisible();
    await page.getByRole("button", { name: "Start workout" }).click();
    await page.getByRole("button", { name: "Leave and resume later" }).click();
    await page.getByRole("link", { name: "Settings" }).click();
    await expect(page.getByText("Offline ready")).toBeVisible();

    release.stage();
    await page.getByRole("button", { name: "Check again" }).click();
    const update = page.getByRole("button", { name: "Update and reload" });
    await expect(update).toBeVisible({ timeout: 15000 });
    await expect(update).toBeDisabled();
    await expect(page.getByRole("alert")).toContainText("saved workout");
    await expect(page.locator('meta[name="release"]')).toHaveCount(0);
    await checkAccessibility(page);
    await screenshot(page, "update-deferred");
    // Simulate a stale tab directly asking the waiting worker to activate.
    const rejected = await page.evaluate(async () => {
      const worker = (await navigator.serviceWorker.ready).waiting;
      if (!worker) throw new Error("Expected a waiting release");
      return new Promise((resolve) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = (event) => resolve(event.data.status);
        worker.postMessage("APPLY", [channel.port2]);
      });
    });
    expect(rejected).toBe("draft");
    await page.close();
    // Exercise the browser's automatic activation path after the last tab closes.
    await expect
      .poll(
        async () => {
          const results = await Promise.all(
            context.serviceWorkers().map((worker) =>
              worker
                .evaluate(() => {
                  const scope = self as unknown as ServiceWorkerGlobalScope;
                  return (
                    !scope.registration.waiting && scope.registration.active?.state === "activated"
                  );
                })
                .catch(() => false),
            ),
          );
          return results.includes(true);
        },
        { timeout: 10000 },
      )
      .toBe(true);
    const reopened = await context.newPage();
    await reopened.goto(release.url);
    await expect(reopened.getByText("0 of 18 sets completed")).toBeVisible();
    await expect(reopened.locator('meta[name="release"]')).toHaveCount(0);
    await reopened.getByRole("link", { name: "Review in Settings" }).click();
    await reopened.getByRole("button", { name: "Back" }).click();
    await reopened.getByRole("button", { name: "Discard workout" }).click();
    await reopened.getByRole("button", { name: "Discard", exact: true }).click();
    await expect(reopened.getByRole("button", { name: /Lower B, change/ })).toBeVisible();
    await reopened.getByRole("link", { name: "Review in Settings" }).click();
    await reopened.getByRole("button", { name: "Check again" }).click();
    const other = await context.newPage();
    await other.goto(release.url);
    await expect(other.getByRole("button", { name: /Lower B, change/ })).toBeVisible();
    const apply = reopened.getByRole("button", { name: "Update and reload" });
    await apply.click();
    await expect(reopened.getByRole("alert")).toContainText("other RepWise tabs");
    await other.close();
    await apply.click();
    await expect(reopened.locator('meta[name="release"]')).toHaveAttribute("content", "next", {
      timeout: 10000,
    });
    await expect(reopened.getByText("Offline ready")).toBeVisible();
    await expect(apply).toHaveCount(0);
    await reopened.getByRole("link", { name: "Home" }).click();
    await expect(reopened.getByRole("button", { name: /Lower B, change/ })).toBeVisible();
    await reopened.close();
  } finally {
    release.close();
  }
});

test("a waiting release applies only after the user agrees", async ({ page }) => {
  const release = await releases();
  try {
    await page.goto(`${release.url}/settings`);
    await expect(page.getByText("Offline ready")).toBeVisible();
    release.stage();
    await page.getByRole("button", { name: "Check again" }).click();
    const apply = page.getByRole("button", { name: "Update and reload" });
    await expect(apply).toBeVisible({ timeout: 15000 });
    await expect(page.locator('meta[name="release"]')).toHaveCount(0);
    await apply.click();
    await expect(page.locator('meta[name="release"]')).toHaveAttribute("content", "next", {
      timeout: 10000,
    });
    await expect(page.getByText("Offline ready")).toBeVisible();
    await expect(apply).toHaveCount(0);
  } finally {
    release.close();
  }
});
