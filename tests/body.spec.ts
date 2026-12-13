import { expect, type Page } from "@playwright/test";
import { checkAccessibility, checkWidth, screenshot, test } from "./browser";

const origin = "http://127.0.0.1:4174";
const path = `${origin}/insights/body`;
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const weight = (page: Page) => page.getByLabel("Morning weight (kg)");
const date = (page: Page) => page.getByLabel("Date", { exact: true });
const note = (page: Page) => page.getByLabel("Note (optional)");
const today = "2026-12-13";
const before = "2026-11-06";
test.use({ viewport: { width: 390, height: 844 }, timezoneId: "Europe/Berlin" });
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-13T10:00:00Z"));
});

async function add(page: Page, day: string, kg: string, home = false) {
  await button(page, home ? "Log body weight" : "Log weight").click();
  await date(page).fill(day);
  await weight(page).fill(kg);
  await button(page, "Save weigh-in").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}
async function fits(page: Page) {
  await checkWidth(page);
  for (const el of [page.getByRole("main"), page.getByRole("dialog")]) {
    if (await el.count())
      expect(await el.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(
        1,
      );
  }
}

test("offline Home and Body share dated readings, corrections and sparse ranges across reload", async ({
  page,
  context,
}) => {
  await page.goto(origin);
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByText("Offline ready")).toBeVisible();
  await context.setOffline(true);
  await button(page, "Back").click();
  await add(page, before, "71,1", true);
  await expect(page.getByText("Weigh-in saved for 6 Nov 2026.")).toBeVisible();
  await expect(page.getByText("71.1 kg", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "View body insights" }).click();
  await expect(page.getByRole("link", { name: "Insights", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByText("No weigh-ins in this range.")).toBeVisible();
  await add(page, today, "71.8");
  await page.reload();
  await expect(page.getByText("+0.7 kg over 37 days", { exact: false })).toBeVisible();
  await expect(page.getByText("6 Nov 2026 – 13 Dec 2026")).toBeVisible();
  await expect(page.getByText("Insufficient weekly coverage")).toBeVisible();
  await expect(page.locator("figure circle")).toHaveCount(1);
  await page.getByRole("radio", { name: "30 days" }).press("ArrowRight");
  await expect(page.locator("figure circle")).toHaveCount(2);
  await screenshot(page, "body-sparse", false);
  await page.getByRole("radio", { name: "90 days" }).press("ArrowRight");
  await expect(page.getByRole("radio", { name: "7 days" })).toBeChecked();
  await expect(page.locator("figure circle")).toHaveCount(1);
  await button(page, "Log weight").click();
  await expect(page.getByRole("dialog", { name: "Correct weigh-in" })).toBeVisible();
  await expect(weight(page)).toHaveValue("71.8");
  await date(page).fill(before);
  await expect(weight(page)).toHaveValue("71.1");
  await date(page).fill(today);
  await weight(page).fill("72,05");
  await note(page).fill("Morning");
  await button(page, "Save correction").click();
  await expect(page.getByText("All time · 2 readings")).toBeVisible();
  await expect(page.getByText("Morning", { exact: true })).toBeVisible();
  await button(page, "Edit weigh-in for 13 Dec 2026").click();
  await date(page).fill(before);
  await expect(page.getByRole("alert")).toContainText("already uses");
  await expect(button(page, "Save correction")).toBeDisabled();
  await date(page).fill("2026-12-12");
  await button(page, "Save correction").click();
  await expect(button(page, "Edit weigh-in for 12 Dec 2026")).toBeVisible();
  await expect(button(page, "Edit weigh-in for 13 Dec 2026")).toHaveCount(0);
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await page.reload();
  await expect(page.getByText("72.05 kg", { exact: true })).toBeVisible();
  await expect(page.getByText(/12 Dec 2026 · \+0.95 kg in 36 days/)).toBeVisible();
});

test("failed write preserves inputs, rapid retry saves once and a stale tab cannot replace it", async ({
  page,
  context,
}) => {
  await page.goto(path);
  await add(page, today, "72");
  const other = await context.newPage();
  await other.goto(path);
  await button(other, "Edit weigh-in for 13 Dec 2026").click();
  await weight(other).fill("90");
  await button(page, "Edit weigh-in for 13 Dec 2026").click();
  await date(page).fill(before);
  await weight(page).fill("70.1");
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === "control") {
        IDBObjectStore.prototype.put = put;
        throw new DOMException("No space", "QuotaExceededError");
      }
      return put.call(this, value, key);
    };
  });
  await button(page, "Save correction").click();
  await expect(page.getByRole("alert")).toContainText("Storage is full");
  await expect(weight(page)).toHaveValue("70.1");
  await expect(date(page)).toHaveValue(before);
  await button(page, "Save correction").evaluate((el) => {
    if (el instanceof HTMLButtonElement) {
      el.click();
      el.click();
    }
  });
  await expect(button(page, "Edit weigh-in for 6 Nov 2026")).toBeVisible();
  await button(other, "Save correction").click();
  await expect(other.getByRole("alert")).toContainText("Local data changed");
  await expect(button(other, "Save correction")).toBeDisabled();
  await other.reload();
  await expect(other.getByText("All time · 1 reading")).toBeVisible();
  await expect(other.getByRole("listitem")).toContainText("70.1 kg");
  await other.close();
});

test("weekly comparison, keyboard, accessible editor and responsive body charts", async ({
  page,
}) => {
  await page.goto(`${origin}/insights`);
  await page.getByRole("link", { name: "Body", exact: true }).press("Enter");
  await expect(page.getByText("No saved weigh-ins yet.")).toBeVisible();
  for (const [day, kg] of [
    ["01", "71.2"],
    ["03", "71.4"],
    ["06", "71.6"],
    ["08", "71.3"],
    ["10", "71.5"],
    ["13", "71.7"],
  ] as const) {
    await add(page, `2026-12-${day}`, kg);
  }
  await expect(page.getByText("Change in average +0.1 kg")).toBeVisible();
  await expect(page.getByText("3 readings", { exact: true })).toHaveCount(2);
  await expect(page.getByText(/over 12 days/)).toBeVisible();
  await checkAccessibility(page);
  await page.reload();
  await expect(page.getByText("Change in average +0.1 kg")).toBeVisible();
  await page.getByRole("main").evaluate((el) => (el.scrollTop = 0));
  await screenshot(page, "body-mobile", false);
  await button(page, "Log weight").press("Enter");
  await weight(page).fill("0");
  await expect(button(page, "Save correction")).toBeDisabled();
  await weight(page).fill("71.7");
  await date(page).fill("2026-12-14");
  await expect(button(page, "Save weigh-in")).toBeDisabled();
  await date(page).fill(today);
  await checkAccessibility(page);
  await screenshot(page, "body-editor", false);
  await page.keyboard.press("Escape");
  await expect(button(page, "Log weight")).toBeFocused();
  for (const [width, height] of [
    [1440, 960],
    [844, 390],
    [320, 700],
  ] as const) {
    await page.setViewportSize({ width, height });
    await fits(page);
    if (width === 1440) await screenshot(page, "body-desktop", false);
  }
  await page.addStyleTag({ content: "html {font-size:200%}" });
  await fits(page);
  await checkAccessibility(page);
  await button(page, "Log weight").press("Enter");
  await fits(page);
  await checkAccessibility(page);
});
