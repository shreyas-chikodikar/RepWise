import { readFile } from "node:fs/promises";
import { chromium, expect, type Page } from "@playwright/test";
import { baseline } from "../src/domain/programme";
import { checkAccessibility, checkWidth, screenshot, test } from "./browser";

const origin = "http://127.0.0.1:4174";
const settings = `${origin}/settings`;
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const ready = (page: Page) =>
  expect(page.getByText("Offline ready", { exact: true })).toBeVisible({ timeout: 15000 });
const weight = (page: Page) => page.getByLabel("Weight (kg per DB)");
const saved = (page: Page) =>
  expect(page.getByText("Saved on this device", { exact: true })).toBeVisible();

async function exportFile(page: Page) {
  const event = page.waitForEvent("download");
  await button(page, "Export JSON").click();
  return readFile(await (await event).path());
}

// Dexie schema 2 used native version 20 and tracked only a completed set count.
async function seedLegacy(page: Page) {
  await page.goto(`${origin}/manifest.webmanifest`);
  await page.evaluate(
    (templates) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("RepWise", 20);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          request.result.close();
          resolve();
        };
        request.onupgradeneeded = () => {
          const db = request.result;
          const changedAt = "2026-12-13T09:00:00.000Z";
          const day = "2026-12-13";
          db.createObjectStore("control", { keyPath: "id" }).add({
            id: "local",
            next: "Lower B",
            generation: "original",
            openSessionId: "legacy",
            revision: 5,
            weeklyGoal: 3,
            changedAt,
          });
          const plans = db.createObjectStore("templates", { keyPath: ["slot", "revision"] });
          for (const plan of templates) plans.add(plan);
          const sessions = db.createObjectStore("sessions", { keyPath: "id" });
          sessions.createIndex("status", "status");
          sessions.createIndex("day", "day");
          sessions.createIndex("[snapshot.slot+day]", ["snapshot.slot", "day"]);
          sessions.add({
            id: "legacy",
            day,
            zone: "Europe/Berlin",
            status: "draft",
            snapshot: templates.find((t) => t.slot === "Upper B"),
            currentRowId: "ub-chest",
            completedWorkingSets: 1,
            revision: 3,
            changedAt,
          });
          db.createObjectStore("measurements", { keyPath: "day" }).add({
            day,
            kg: 71.2,
            revision: 1,
            changedAt,
          });
        };
      }),
    baseline,
  );
}

test("migrated draft survives a browser restart offline and a cross-profile backup round trip", async ({
  channel,
  page: target,
}, info) => {
  const start = (offline: boolean) =>
    chromium.launchPersistentContext(info.outputPath("profile"), {
      channel,
      offline,
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: "reduce",
    });
  const first = await start(false);
  try {
    const page = await first.newPage();
    await seedLegacy(page);
    await page.goto(settings);
    await ready(page);
    const upgraded = JSON.parse((await exportFile(page)).toString());
    expect(upgraded).toMatchObject({
      schemaVersion: 3,
      records: {
        control: [
          { generation: "original", revision: 5, next: "Lower B", openSessionId: "legacy" },
        ],
        sessions: [
          {
            source: "template",
            changes: {},
            snapshot: baseline.find((t) => t.slot === "Upper B"),
            completedWorkingSets: 1,
            revision: 3,
          },
        ],
      },
    });
    await first.setOffline(true);
    await page.goto(origin);
    await button(page, "Resume workout").tap();
    await button(page, "Skip check-in").tap();
    await expect(page.getByText("Set 2 of 3")).toBeVisible();
    await weight(page).fill("17,");
    await saved(page);
  } finally {
    await first.close();
  }

  const second = await start(true);
  try {
    const page = await second.newPage();
    await page.goto(origin);
    expect(await page.evaluate(() => navigator.onLine)).toBe(false);
    await button(page, "Resume workout").tap();
    await expect(weight(page)).toHaveValue("17,");
    await screenshot(page, "release-recovered", false);
    await weight(page).fill("17,5");
    await page.getByRole("textbox", { name: "Reps", exact: true }).fill("10");
    await page
      .getByRole("group", { name: "Reps in reserve (RIR)" })
      .locator("label")
      .filter({ hasText: /^2$/ })
      .tap();
    await button(page, "Complete set").tap();
    await expect(page.getByText("Set 3 of 3")).toBeVisible();
    await button(page, "Review workout").tap();
    await button(page, "Save partial workout").tap();
    await expect(button(page, "Lower B, change next workout")).toBeVisible();
    await page.goto(`${origin}/history/legacy`);
    await button(page, "Repeat workout").tap();
    await expect(page.getByText("0 of 20 sets completed")).toBeVisible();
    await page.goto(settings);
    await ready(page);
    const buffer = await exportFile(page);
    const original = JSON.parse(buffer.toString()).records;
    expect(original.measurements).toMatchObject([{ kg: 71.2 }]);
    expect(original.sessions).toHaveLength(2);
    expect(original.sessions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          status: "partial",
          completedWorkingSets: 2,
          log: expect.objectContaining({
            sets: [expect.objectContaining({ number: 2, kg: 17.5, amount: 10, rir: "2" })],
          }),
        }),
        expect.objectContaining({
          status: "draft",
          completedWorkingSets: 0,
          repeatedFrom: "legacy",
        }),
      ]),
    );
    await target.goto(settings);
    await ready(target);
    await target.context().setOffline(true);
    await target
      .getByLabel("Restore JSON")
      .setInputFiles({ name: "roundtrip.json", mimeType: "application/json", buffer });
    await expect(target.getByRole("dialog")).toContainText("Checksum verified");
    await target.getByLabel("Type RESTORE to confirm").fill("RESTORE");
    await button(target, "Replace local data").click();
    await expect(target.getByText("Backup restored on this device.")).toBeVisible();
    await target.reload();
    const restored = JSON.parse((await exportFile(target)).toString()).records;
    expect(restored.control[0].generation).not.toBe(original.control[0].generation);
    expect(restored).toEqual({
      ...original,
      control: [{ ...original.control[0], generation: restored.control[0].generation }],
    });
    await target.goto(origin);
    await button(target, "Resume workout").click();
    await expect(target.getByText("0 of 20 sets completed")).toBeVisible();
  } finally {
    await second.close();
  }
});

test("a missing workout review file can be repaired without losing the draft", async ({
  context,
}) => {
  const page = await context.newPage();
  const crashes: string[] = [];
  page.on("pageerror", (error) => crashes.push(error.message));
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto(settings);
  await ready(page);
  await page.goto(origin);
  await page.getByRole("radio", { name: /Upper B/ }).check();
  await button(page, "Save next workout").click();
  await button(page, "Start workout").click();
  await button(page, "Skip check-in").click();
  await weight(page).fill("21");
  await page.getByRole("textbox", { name: "Reps", exact: true }).fill("10");
  await page
    .getByRole("group", { name: "Reps in reserve (RIR)" })
    .locator("label")
    .filter({ hasText: /^2$/ })
    .click();
  await button(page, "Complete set").click();
  await expect(page.getByText("Set 2 of 3")).toBeVisible();
  await page.evaluate(async () => {
    const name = (await caches.keys()).find((k) => k.startsWith("repwise-shell-"));
    if (!name) throw new Error("Missing offline cache");
    const cache = await caches.open(name);
    const asset = (await cache.keys()).find((r) => r.url.includes("/assets/Review-"));
    if (!asset || !(await cache.delete(asset))) throw new Error("Missing review asset");
  });
  await context.setOffline(true);
  await button(page, "Review workout").press("Enter");
  await expect(page.getByRole("alert")).toContainText("Couldn’t load this screen");
  await checkWidth(page);
  await checkAccessibility(page);
  await screenshot(page, "release-repair", false);
  await button(page, "Retry loading").press("Enter");
  await expect(
    page.getByRole("status").filter({ hasText: /connect to the internet/i }),
  ).toBeVisible();
  await page.addStyleTag({ content: "html {font-size:200%}" });
  await checkWidth(page);
  expect(
    await page.getByRole("main").evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  await context.setOffline(false);
  await button(page, "Retry loading").press("Enter");
  await expect(page.getByText("1 of 20 working sets")).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(button(page, "Save partial workout")).toBeEnabled();
  expect(crashes).toEqual([]);
});
