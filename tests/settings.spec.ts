import { readFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";
import { checkAccessibility, checkWidth, screenshot, test } from "./browser";

const origin = "http://127.0.0.1:4174";
const settings = `${origin}/settings`;
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const restore = (page: Page) => page.getByLabel("Restore JSON");
const upload = (page: Page, buffer: Buffer) =>
  restore(page).setInputFiles({ name: "test.json", mimeType: "application/json", buffer });
const dialog = (page: Page) => page.getByRole("dialog");
async function download(page: Page, name = "Export JSON") {
  const event = page.waitForEvent("download");
  await button(page, name).click();
  const file = await event;
  return readFile(await file.path());
}
async function fits(page: Page) {
  await checkWidth(page);
  for (const region of [page.getByRole("main"), dialog(page)]) {
    if (await region.count())
      expect(await region.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  }
}
test.use({ viewport: { width: 390, height: 844 } });

test("offline preferences, equipment, private JSON and CSV, reset and verified restore", async ({
  page,
  context,
}) => {
  await page.goto(origin);
  await page.getByRole("radio", { name: /Upper A/ }).check();
  await button(page, "Save next workout").click();
  await button(page, "Start workout").waitFor();
  await button(page, "Log body weight").click();
  await page.getByLabel("Morning weight (kg)").fill("71,3");
  await button(page, "Save weigh-in").click();
  await page.getByRole("link", { name: /Backup due/ }).click();
  await expect(page.getByText("Offline ready")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Backup & restore" })).toBeInViewport();
  await context.setOffline(true);
  await button(page, "Edit preferences").press("Enter");
  await page.getByLabel("Weekly workout goal").selectOption("4");
  await page.getByLabel("Backup reminder").selectOption("30");
  await page.getByRole("switch", { name: "Start in focus mode" }).press("Space");
  await page.getByRole("switch", { name: "Ask for a check-in" }).press("Space");
  await checkAccessibility(page);
  await screenshot(page, "settings-preferences", false);
  await button(page, "Save preferences").click();
  await expect(page.getByText("Preferences saved on this device.")).toBeVisible();
  await page.getByRole("link", { name: "Manage equipment" }).click();
  await expect(page.getByLabel("Search exercises")).toBeVisible();
  await page.getByRole("link", { name: "Back to Settings" }).click();
  await page.reload();
  await expect(page.getByText("4 workouts", { exact: true })).toBeVisible();
  await expect(page.getByText("Backup due", { exact: true })).toBeVisible();
  await screenshot(page, "settings-mobile", false);
  await page.setViewportSize({ width: 1440, height: 1050 });
  await expect(page.getByText("Offline ready")).toBeVisible();
  await screenshot(page, "settings-desktop", false);
  const source = await download(page);
  expect(JSON.parse(source.toString()).checksum).toMatch(/^[0-9a-f]{64}$/);
  await button(page, "Confirm I saved the file").click();
  await expect(page.getByText("Backup date confirmed.")).toBeVisible();
  await expect(page.getByText("Backup due", { exact: true })).toHaveCount(0);
  const csv = await download(page, "Export weight CSV");
  expect(csv.toString()).toContain('"71.3"');
  expect((await download(page, "Export sets CSV")).toString()).toContain("load_type");
  await upload(page, csv);
  await expect(page.getByRole("alert")).toContainText("invalid records");
  await button(page, "Reset local data").click();
  await expect(button(page, "Erase local data")).toBeDisabled();
  await page.getByLabel("Type RESET to confirm").fill("RESET");
  await button(page, "Erase local data").click();
  await expect(page.getByText("3 workouts", { exact: true })).toBeVisible();
  await expect(page.getByText("0 saved workouts · 0 weigh-ins")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await upload(page, source);
  await expect(dialog(page)).toContainText("Checksum verified");
  await expect(dialog(page)).toContainText("File · Upper A");
  await checkAccessibility(page);
  await screenshot(page, "settings-restore", false);
  await page.getByLabel("Type RESTORE to confirm").fill("RESTORE");
  await button(page, "Replace local data").click();
  await expect(page.getByText("Backup restored on this device.")).toBeVisible();
  await page.goto(origin);
  await expect(page.getByText(/0 of 4/)).toBeVisible();
  await expect(page.getByText("71.3 kg", { exact: true })).toBeVisible();
  await button(page, "Start workout").click();
  await expect(button(page, "Exit focus")).toBeVisible();
  await page.goto(settings);
  await expect(restore(page)).toBeDisabled();
  await expect(button(page, "Reset local data")).toBeDisabled();
  const draft = await download(page);
  const clean = await context.browser()?.newContext();
  if (!clean) throw new Error("Missing browser");
  try {
    const target = await clean.newPage();
    await target.goto(settings);
    await upload(target, draft);
    await target.getByLabel("Type RESTORE to confirm").fill("RESTORE");
    await button(target, "Replace local data").click();
    await expect(restore(target)).toBeDisabled();
    await target.goto(origin);
    await button(target, "Resume workout").click();
    await expect(button(target, "Exit focus")).toBeVisible();
  } finally {
    await clean.close();
  }
});

test("corrupt files, stale preview, cancel and interrupted replace keep newer records", async ({
  page,
  context,
}) => {
  await page.goto(settings);
  const source = await download(page);
  const broken = JSON.parse(source.toString());
  broken.records.control[0].weeklyGoal = 6;
  await upload(page, Buffer.from(JSON.stringify(broken)));
  await expect(page.getByRole("alert")).toContainText("integrity check");
  await expect(dialog(page)).toHaveCount(0);
  await upload(page, source);
  await expect(dialog(page)).toBeVisible();
  const other = await context.newPage();
  await other.goto(origin);
  await other.getByRole("radio", { name: /Lower A/ }).check();
  await button(other, "Save next workout").click();
  await expect(button(other, "Start workout")).toBeVisible();
  await page.getByLabel("Type RESTORE to confirm").fill("RESTORE");
  await button(page, "Replace local data").click();
  await expect(dialog(page).getByRole("alert")).toContainText("Local data changed");
  await button(page, "Cancel").click();
  await expect(page.getByText("Lower A", { exact: true })).toBeVisible();
  await other.close();
  await upload(page, source);
  await page.getByLabel("Type RESTORE to confirm").fill("RESTORE");
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === "control") {
        IDBObjectStore.prototype.put = put;
        throw new DOMException("Full", "QuotaExceededError");
      }
      return put.call(this, value, key);
    };
  });
  await button(page, "Replace local data").click();
  await expect(dialog(page).getByRole("alert")).toContainText("Nothing was replaced");
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(page.getByText("Lower A", { exact: true })).toBeVisible();
  await expect(restore(page)).toBeEnabled();
  await button(page, "Reset local data").click();
  await button(page, "Cancel").click();
  await expect(page.getByText("Lower A", { exact: true })).toBeVisible();
});

test("settings, restore and reset dialogs support keyboard, landscape and 200% text", async ({
  page,
}) => {
  await page.goto(settings);
  const source = await download(page);
  for (const [width, height] of [
    [844, 390],
    [320, 700],
  ] as const) {
    await page.setViewportSize({ width, height });
    if (width === 320) await page.addStyleTag({ content: "html{font-size:200%}" });
    await fits(page);
    await checkAccessibility(page);
    await button(page, "Edit preferences").press("Enter");
    await fits(page);
    await page.keyboard.press("Escape");
    await expect(button(page, "Edit preferences")).toBeFocused();
    await upload(page, source);
    await expect(dialog(page)).toBeVisible();
    await fits(page);
    await checkAccessibility(page);
    await button(page, "Cancel").press("Enter");
    await button(page, "Reset local data").press("Enter");
    await fits(page);
    await page.keyboard.press("Escape");
  }
});

test("T07 · equal-count changes are visible and cancelling restore and reset leaves all records intact", async ({
  page,
}) => {
  await page.goto(origin);
  await button(page, "Log body weight").click();
  await page.getByLabel("Morning weight (kg)").fill("71");
  await button(page, "Save weigh-in").click();
  await expect(dialog(page)).toHaveCount(0);
  await page.goto(settings);
  const file = await download(page);
  await page.goto(`${origin}/insights/body`);
  await button(page, "Log weight").click();
  await page.getByLabel("Morning weight (kg)").fill("72");
  await button(page, "Save correction").click();
  await expect(dialog(page)).toHaveCount(0);
  await page.goto(settings);
  const before = JSON.parse((await download(page)).toString()).records;
  await upload(page, file);
  await expect(dialog(page)).toContainText("Weigh-ins · 0 added · 1 changed · 0 removed");
  await checkAccessibility(page);
  await screenshot(page, "release-comparison", false);
  await button(page, "Cancel").click();
  await button(page, "Reset local data").click();
  await page.getByLabel("Type RESET to confirm").fill("RESET");
  await button(page, "Cancel").click();
  expect(JSON.parse((await download(page)).toString()).records).toEqual(before);
});
