import { readFile } from "node:fs/promises";
import { chromium, expect, type Page } from "@playwright/test";
import { checkAccessibility, checkWidth, screenshot, test } from "./browser";

const origin = "http://127.0.0.1:4174";
async function ready(page: Page) {
  await expect(page.getByText("Offline ready", { exact: true })).toBeVisible({ timeout: 15000 });
}
async function backup(page: Page) {
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON" }).click();
  const file = await pending;
  expect(file.suggestedFilename()).toMatch(/^RepWise-.*\.json$/);
  await expect(page.getByRole("status").filter({ hasText: "Download requested" })).toBeVisible();
  return JSON.parse(await readFile(await file.path(), "utf8"));
}

test("Chrome reports no installability errors in a temporary normal profile", async ({
  channel,
}) => {
  const profile = await chromium.launchPersistentContext("", { channel, headless: true });
  try {
    const page = await profile.newPage();
    await page.goto(`${origin}/settings`);
    await ready(page);
    const session = await profile.newCDPSession(page);
    expect((await session.send("Page.getInstallabilityErrors")).installabilityErrors).toEqual([]);
    await session.detach();
  } finally {
    await profile.close();
  }
});

test("the first install check can fetch a protected manifest before offline setup", async ({
  channel,
}) => {
  const profile = await chromium.launchPersistentContext("", {
    channel,
    headless: true,
    serviceWorkers: "block",
  });
  try {
    await profile.addCookies([{ name: "preview", value: "test", url: origin, httpOnly: true }]);
    await profile.route(`${origin}/manifest.webmanifest`, async (route) => {
      const cookie = await route.request().headerValue("cookie");
      if (cookie === "preview=test") await route.continue();
      else await route.fulfill({ status: 401 });
    });
    const page = await profile.newPage();
    const session = await profile.newCDPSession(page);
    await page.goto(origin);
    const manifest = await session.send("Page.getAppManifest");
    expect(manifest.errors).toEqual([]);
    expect(JSON.parse(manifest.data ?? "{}").short_name).toBe("RepWise");
    expect((await session.send("Page.getInstallabilityErrors")).installabilityErrors).toEqual([]);
    await session.detach();
  } finally {
    await profile.close();
  }
});

test("production serves a standalone manifest and reopens Home and Settings offline", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin);
  const manifest = await page.evaluate(async () => (await fetch("/manifest.webmanifest")).json());
  expect(manifest).toMatchObject({ start_url: "/", scope: "/", display: "standalone" });
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual([
    "192x192",
    "512x512",
    "512x512",
  ]);
  await page.getByRole("radio", { name: /Upper B/ }).check();
  await page.getByRole("button", { name: "Save next workout" }).click();
  await expect(page.getByRole("button", { name: /Upper B, change/ })).toBeVisible();
  await page.getByRole("link", { name: "Settings" }).click();
  await ready(page);
  await checkAccessibility(page);
  await screenshot(page, "offline-ready");
  await page.close();
  await context.setOffline(true);
  const reopened = await context.newPage();
  await reopened.goto(origin);
  await expect(reopened.getByRole("button", { name: /Upper B, change/ })).toBeVisible();
  await reopened.locator(".muscle-map").evaluate((el) => (el as HTMLImageElement).decode());
  await reopened.goto(`${origin}/settings`);
  await ready(reopened);
  const data = await backup(reopened);
  expect(data).toMatchObject({
    format: "repwise-backup",
    formatVersion: 1,
    schemaVersion: 3,
    counts: { control: 1, templates: 4, sessions: 0, measurements: 0 },
  });
  expect(data.records.control[0].next).toBe("Upper B");
  expect(data.records.templates.flatMap((t: { rows: unknown[] }) => t.rows)).toHaveLength(30);
  const assets = await reopened.evaluate(async () => {
    const keys = await caches.keys();
    const urls = await Promise.all(
      keys.map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)),
    );
    return urls.flat();
  });
  expect(assets.filter((url) => url.includes(".woff2"))).toHaveLength(2);
  expect(assets.filter((url) => url.includes(".webp"))).toHaveLength(2);
  expect(assets.some((url) => url.includes(".json") || url.includes("blob:"))).toBe(false);
  await reopened.close();
});

test("readiness detects missing cached artwork and a failed storage probe", async ({ page }) => {
  await page.goto(`${origin}/settings`);
  await ready(page);
  const check = page.getByRole("button", { name: "Check again" });
  await page.evaluate(async () => {
    const name = (await caches.keys()).find((k) => k.startsWith("repwise-shell-"));
    if (!name) throw new Error("No offline cache");
    const cache = await caches.open(name);
    const file = (await cache.keys()).find((r) => r.url.includes(".webp"));
    if (!file) throw new Error("No artwork");
    await cache.delete(file);
    window.dispatchEvent(new Event("focus"));
  });
  await expect(page.getByText("Offline setup incomplete")).toBeVisible();
  await check.click();
  await ready(page);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = () => {
      IDBObjectStore.prototype.put = put;
      throw new DOMException("Insufficient space", "QuotaExceededError");
    };
  });
  await check.click();
  await expect(page.getByText(/Storage is full/)).toBeVisible();
  await expect(page.getByText("Offline ready")).toHaveCount(0);
  expect((await backup(page)).records.control[0].revision).toBe(0);
  await check.click();
  await ready(page);
  await page.evaluate(async () => {
    await caches.delete("repwise-versions");
    window.dispatchEvent(new Event("focus"));
  });
  await expect(page.getByText("Offline setup incomplete")).toBeVisible();
  await check.click();
  await ready(page);
});

test("Settings reflows with enlarged text and excludes preview data from export", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/");
  await page.getByRole("button", { name: "Home preview" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "In progress" }).click();
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByText("Development preview")).toBeVisible();
  expect(await page.evaluate(() => navigator.serviceWorker.controller)).toBeNull();
  await checkWidth(page);
  await checkAccessibility(page);
  await page.addStyleTag({ content: "html {font-size:200%}" });
  await checkWidth(page);
  expect(
    await page.getByRole("main").evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  const data = await backup(page);
  expect(data.records.control[0].next).toBeNull();
  expect(data.records.sessions).toEqual([]);
  expect(data.records.measurements).toEqual([]);
});
