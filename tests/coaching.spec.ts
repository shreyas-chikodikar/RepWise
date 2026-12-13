import { readFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";
import { checkAccessibility, checkWidth, screenshot, test } from "./browser";

const origin = "http://127.0.0.1:4174";
const route = `${origin}/insights/review`;
const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
const paste = (p: Page) => p.getByLabel("Paste reply JSON");
const dialog = (p: Page) => p.getByRole("dialog");
const target = (p: Page) => p.getByRole("definition").filter({ hasText: /^\d+–\d+ kcal$/ });
async function preview(page: Page) {
  await button(page, "Preview export").click();
  await expect(paste(page)).toBeVisible();
  const pending = page.waitForEvent("download");
  await button(page, "Download review JSON").click();
  const file = await pending;
  expect(file.suggestedFilename()).toMatch(/^RepWise-review-.*\.json$/);
  return JSON.parse(await readFile(await file.path(), "utf8"));
}
function response(data: { startDate: string; endDate: string; exportId: string }) {
  return {
    formatVersion: 1,
    exportId: data.exportId,
    startDate: data.startDate,
    endDate: data.endDate,
    calories: { min: 2400, max: 2500 },
    protein: { min: 115, max: 125 },
    fat: { min: 55, max: 70 },
    recommendation: "change",
    reason: "Test suggestion for review.",
    trainingAdvice: "Keep the current programme.",
    evidence: ["coverage", "M1"],
    nextReviewDays: 14,
  };
}
async function fits(page: Page) {
  await checkWidth(page);
  for (const el of [page.getByRole("main"), dialog(page)])
    if (await el.count())
      expect(await el.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
}
test.use({ viewport: { width: 390, height: 844 } });
test("manual exchange works offline, remembers the export and separates advice from selective approvals", async ({
  page,
  context,
}) => {
  await page.goto(`${origin}/settings`);
  await expect(page.getByText("Offline ready")).toBeVisible();
  await context.setOffline(true);
  await page.goto(`${origin}/insights`);
  await page.getByRole("link", { name: "AI review" }).press("Enter");
  await expect(target(page)).toHaveText("2350–2450 kcal");
  await page.getByLabel("Review type").selectOption("Two-week lean bulk");
  await page.getByLabel("How closely").selectOption("Consistent");
  await screenshot(page, "review-mobile", false);
  const data = await preview(page);
  expect(data).toMatchObject({
    format: "repwise-review",
    formatVersion: 1,
    kind: "Two-week lean bulk",
    workouts: [],
    actualIntake: null,
    adherence: "Consistent",
  });
  expect(data.weightWeeks).toHaveLength(2);
  await page.getByText("Full review data", { exact: true }).click();
  expect(JSON.parse(await page.getByLabel("Review data JSON").inputValue())).toEqual(data);
  await page.getByText("Prompt and reply format", { exact: true }).click();
  await expect(page.getByLabel("Review prompt")).toHaveValue(new RegExp(data.exportId));
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (value: string) => {
          document.body.dataset.copied = value;
        },
      },
    }),
  );
  await button(page, "Copy prompt and data").click();
  await expect(page.getByText(/Copied. Paste/)).toBeVisible();
  const clipboard = await page.evaluate(() => document.body.dataset.copied);
  expect(clipboard).toContain(data.exportId);
  expect(clipboard).toContain("repwise-review");
  await page.reload();
  await expect(page.getByText(`Export ID · ${data.exportId}`, { exact: true })).toBeVisible();
  const reply = response(data);
  await paste(page).fill(JSON.stringify({ ...reply, evidence: ["W1234"] }));
  await button(page, "Validate reply").click();
  await expect(page.getByRole("alert")).toContainText("evidence ID");
  await paste(page).fill(JSON.stringify(reply));
  await button(page, "Validate reply").click();
  await expect(page.getByText("Cited evidence")).toBeVisible();
  await expect(page.getByText(/Limited evidence for a change/)).toBeVisible();
  await checkAccessibility(page);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("main").evaluate((e) => (e.scrollTop = 0));
  await screenshot(page, "review-desktop", false);
  await button(page, "Save advice only").click();
  await expect(page.getByText(/Advice saved/)).toBeVisible();
  await expect(target(page)).toHaveText("2350–2450 kcal");
  await page.reload();
  await expect(page.getByText("Awaiting your decision")).toBeVisible();
  await page.getByRole("checkbox", { name: /Energy/ }).check();
  await button(page, "Review selected changes").click();
  await expect(dialog(page)).toContainText("110–120 g");
  await expect(dialog(page)).toContainText("2400–2500 kcal");
  await checkAccessibility(page);
  await button(page, "Cancel").click();
  await expect(target(page)).toHaveText("2350–2450 kcal");
  await page.setViewportSize({ width: 390, height: 844 });
  await button(page, "Review selected changes").click();
  await screenshot(page, "review-confirm", false);
  await button(page, "Confirm decision").click();
  await expect(target(page)).toHaveText("2400–2500 kcal");
  await expect(page.getByText("Protein · Declined")).toBeVisible();
  await expect(page.getByText("Energy · Accepted")).toBeVisible();
  await page.getByRole("link", { name: "Body", exact: true }).click();
  await page.reload();
  await expect(target(page)).toHaveText("2400–2500 kcal");
  await page.getByRole("link", { name: "Review targets and history" }).click();
  const next = await preview(page);
  expect(next.dailyTargets.protein.min).toBe(110);
  expect(next.historyOfAdvice[0].decision.accepted).toEqual(["calories"]);
  await paste(page).fill(JSON.stringify(reply));
  await button(page, "Validate reply").click();
  await expect(page.getByRole("alert")).toContainText("export ID");
  await expect(button(page, "Save advice only")).toHaveCount(0);
});

test("a second tab expires a checked reply and an interrupted decision is safe to retry", async ({
  page,
  context,
}) => {
  await page.goto(route);
  const data = await preview(page);
  await paste(page).fill(JSON.stringify(response(data)));
  await button(page, "Validate reply").click();
  await expect(button(page, "Save advice only")).toBeVisible();
  const other = await context.newPage();
  await other.goto(origin);
  await other.getByRole("radio", { name: /Upper A/ }).check();
  await button(other, "Save next workout").click();
  await expect(page.getByRole("alert")).toContainText("export is stale");
  await expect(button(page, "Save advice only")).toHaveCount(0);
  await other.close();
  const next = await preview(page);
  await paste(page).fill(JSON.stringify(response(next)));
  await button(page, "Validate reply").click();
  await button(page, "Save advice only").click();
  await page.getByRole("checkbox", { name: /Protein/ }).check();
  await button(page, "Review selected changes").click();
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
  await button(page, "Confirm decision").click();
  await expect(dialog(page).getByRole("alert")).toContainText("Storage is full");
  await button(page, "Confirm decision").click();
  await expect(page.getByText("Protein · Accepted")).toBeVisible();
  await expect(target(page)).toHaveText("2350–2450 kcal");
});

test("manual review reflows in landscape and at 200% text, with keyboard and accessible validation", async ({
  page,
}) => {
  await page.goto(route);
  await page.getByLabel("Review type").selectOption("Exercise plateau");
  await expect(button(page, "Preview export")).toBeDisabled();
  await page.getByLabel("Exercise to review").selectOption("machine-chest-press");
  await page.setViewportSize({ width: 844, height: 390 });
  await fits(page);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addStyleTag({ content: "html {font-size:200%}" });
  await fits(page);
  await checkAccessibility(page);
  const data = await preview(page);
  expect(data.exerciseId).toBe("machine-chest-press");
  await fits(page);
  await paste(page).fill(JSON.stringify(response(data)));
  await button(page, "Validate reply").press("Enter");
  await fits(page);
  await checkAccessibility(page);
  await button(page, "Save advice only").press("Enter");
  await button(page, "Keep current targets").press("Enter");
  await fits(page);
  await checkAccessibility(page);
  await button(page, "Confirm decision").press("Enter");
  await expect(page.getByText(/Targets kept/)).toBeVisible();
  await fits(page);
});
