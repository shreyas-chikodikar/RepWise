import { expect, type Page } from "@playwright/test";
import { checkAccessibility, checkWidth, screenshot, test } from "./browser";

const preview = async (page: Page, state: string) => {
  await page.getByRole("button", { name: "Home preview" }).click();
  await page.getByRole("dialog").getByRole("button", { name: state, exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
};

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Save next workout" })).toBeDisabled();
});

for (const state of ["Ready", "First use", "In progress"]) {
  test(`${state} reflows on phones, landscape and desktop`, async ({ page }) => {
    test.setTimeout(60000);
    await preview(page, state);
    await expect(page.getByRole("listitem")).toHaveCount(7);
    await expect(page.locator('li[aria-current="date"]')).toHaveCount(1);
    for (const width of [320, 360, 390, 430, 768, 844, 1440]) {
      await page.setViewportSize({ width, height: width === 844 ? 390 : width >= 768 ? 900 : 844 });
      await checkWidth(page);
      const main = page.getByRole("main");
      expect(await main.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      if (state !== "First use") {
        await expect(page.locator(".muscle-map")).toBeVisible();
        await page.locator(".muscle-map").evaluate((el) => (el as HTMLImageElement).decode());
      }
      await screenshot(page, `home-${state.toLowerCase().replace(" ", "-")}-${width}`);
      if (width === 320 || width === 1440) await checkAccessibility(page);
    }
    await page.setViewportSize({ width: 320, height: 700 });
    await page.addStyleTag({ content: "html {font-size:200%}" });
    await checkWidth(page);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(700);
    expect(
      await page.getByRole("main").evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    await page.getByRole("button", { name: "Log body weight" }).scrollIntoViewIfNeeded();
    await expect(page.getByRole("button", { name: "Log body weight" })).toBeInViewport({
      ratio: 1,
    });
  });
}

test("a first choice stays separate from starting, survives navigation and never creates history", async ({
  page,
}) => {
  await preview(page, "First use");
  await expect(page.getByRole("radio")).toHaveCount(4);
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  const select = page.getByRole("button", { name: "Set next workout" });
  await expect(select).toBeDisabled();
  await expect(page.getByText("0 of 3", { exact: false })).toBeVisible();
  await expect(page.getByRole("img", { name: /Weight trend/ })).toHaveCount(0);
  await page.getByRole("radio", { name: /Lower A/ }).check();
  await select.click();
  await expect(page.getByRole("region", { name: "Workout" })).toBeFocused();
  await expect(page.getByText("6 exercises · 15 sets")).toBeVisible();
  await expect(page.getByRole("button", { name: "Resume workout" })).toHaveCount(0);
  await page.locator(".muscle-map").evaluate((el) => (el as HTMLImageElement).decode());
  await screenshot(page, "home-lower");
  await page.getByRole("button", { name: "Start workout" }).click();
  await expect(page.getByText("0 of 15 sets completed")).toBeVisible();
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Resume workout" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Leg press");
  await expect(dialog).toContainText("Workout logging is unavailable");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Resume workout" })).toBeFocused();
  await page.getByRole("button", { name: "Discard workout" }).click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Resume workout" })).toBeVisible();
  await page.getByRole("button", { name: "Discard workout" }).click();
  await screenshot(page, "discard", false);
  await dialog.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(page.getByRole("button", { name: /Lower A, change/ })).toBeVisible();
  await expect(page.getByText("0 of 3", { exact: false })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recent progress" })).toHaveCount(0);
});

test("switching slots by keyboard and previewing a weigh-in", async ({ page }) => {
  await preview(page, "Ready");
  const change = page.getByRole("button", { name: /change next workout/ });
  await change.press("Enter");
  const dialog = page.getByRole("dialog");
  await checkAccessibility(page);
  await dialog.getByRole("radio", { name: /Upper B/ }).press("ArrowDown");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(change).toHaveAccessibleName(/Lower B/);
  await expect(page.getByText("7 exercises · 18 sets")).toBeVisible();
  await preview(page, "First use");
  await page.getByRole("button", { name: "Log body weight" }).click();
  const input = dialog.getByRole("spinbutton");
  await input.fill("0");
  await expect(dialog.getByRole("button", { name: "Preview weight" })).toBeDisabled();
  await input.fill("75.2");
  await dialog.getByRole("button", { name: "Preview weight" }).click();
  await expect(page.getByText("75.2 kg")).toBeVisible();
  await expect(page.getByText(/three different days/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Save next workout" })).toBeDisabled();
  await expect(page.getByText("75.2 kg")).toHaveCount(0);
});

test("production restores the Home draft without advancing attendance", async ({ page }) => {
  await page.goto("http://127.0.0.1:4174/");
  await page.getByRole("radio", { name: /Upper A/ }).check();
  await page.reload();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await page.getByRole("radio", { name: /Upper A/ }).check();
  await page.getByRole("button", { name: "Save next workout" }).click();
  await expect(page.getByRole("region", { name: "Workout" })).toBeFocused();
  await page.getByRole("button", { name: "Start workout" }).click();
  await expect(page.getByText("0 of 18 sets completed")).toBeVisible();
  await page.reload();
  await expect(page.getByText("0 of 18 sets completed")).toBeVisible();
  await page.getByRole("link", { name: "Back to Home" }).click();
  await expect(page.getByRole("button", { name: "Resume workout" })).toBeVisible();
  await page.getByRole("button", { name: "Discard workout" }).click();
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(page.getByRole("button", { name: /Upper A, change/ })).toBeVisible();
  await expect(page.getByRole("img", { name: /Weight trend/ })).toHaveCount(0);
  await expect(page.getByText(/0 of 3/)).toBeVisible();
  await checkAccessibility(page);
  await screenshot(page, "saved-production");
});

test("local changes cross tabs but sample choices and weights stay isolated", async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  await other.goto("/");
  await expect(other.getByRole("radio")).toHaveCount(4);
  await page.getByRole("radio", { name: /Lower A/ }).check();
  await page.getByRole("button", { name: "Save next workout" }).click();
  await expect(other.getByRole("button", { name: /Lower A, change/ })).toBeVisible();
  await other.getByRole("button", { name: /Lower A, change/ }).click();
  await other.getByRole("radio", { name: /Lower B/ }).check();
  await other.keyboard.press("Escape");
  await expect(other.getByRole("button", { name: /Lower A, change/ })).toBeVisible();
  await other.getByRole("button", { name: /Lower A, change/ }).click();
  await other.getByRole("radio", { name: /Lower B/ }).check();
  await other.getByRole("button", { name: "Save next workout" }).click();
  await expect(page.getByRole("button", { name: /Lower B, change/ })).toBeVisible();
  await other.close();
  await preview(page, "First use");
  await page.getByRole("radio", { name: /Upper B/ }).check();
  await page.getByRole("button", { name: "Set next workout" }).click();
  await preview(page, "Ready");
  await expect(page.getByText("72.4 kg", { exact: true })).toBeVisible();
  await preview(page, "Back to local data");
  await expect(page.getByRole("button", { name: /Lower B, change/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /Lower B, change/ })).toBeVisible();
  await expect(page.getByText("72.4 kg")).toHaveCount(0);
  await expect(page.getByText("Recent progress")).toHaveCount(0);
});

test("a failed write keeps the selection available for retry", async ({ page }) => {
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = () => {
      IDBObjectStore.prototype.put = put;
      throw new DOMException("Test failure", "QuotaExceededError");
    };
  });
  const choice = page.getByRole("radio", { name: /Upper B/ });
  await choice.check();
  const save = page.getByRole("button", { name: "Save next workout" });
  await save.click();
  await expect(page.getByRole("alert")).toContainText("Couldn’t save");
  await expect(choice).toBeChecked();
  await checkAccessibility(page);
  await save.click();
  await expect(page.getByRole("button", { name: /Upper B, change/ })).toBeVisible();
});

test("unavailable storage offers recovery without silently resetting the data", async ({
  page,
}) => {
  await page.getByRole("radio", { name: /Lower B/ }).check();
  await page.getByRole("button", { name: "Save next workout" }).click();
  await expect(page.getByRole("button", { name: /Lower B, change/ })).toBeVisible();
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = () => {
      IDBFactory.prototype.open = open;
      throw new DOMException("Site data unavailable", "SecurityError");
    };
  });
  await page.reload();
  await expect(page.getByRole("alert")).toContainText("Can’t open");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("button", { name: /Lower B, change/ })).toBeVisible();
});

test("narrow touch screens can save and change the next workout at enlarged text", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    baseURL,
    isMobile: true,
    hasTouch: true,
    viewport: { width: 320, height: 700 },
  });
  try {
    await page.goto("/");
    await page.addStyleTag({ content: "html {font-size:200%}" });
    await page.getByRole("radio", { name: /Upper A/ }).tap();
    await page.getByRole("button", { name: "Save next workout" }).tap();
    await page.getByRole("button", { name: /Upper A, change/ }).tap();
    await checkWidth(page);
    await page.getByRole("radio", { name: /Lower A/ }).tap();
    await page.getByRole("button", { name: "Save next workout" }).tap();
    await expect(page.getByRole("button", { name: /Lower A, change/ })).toBeVisible();
    await checkWidth(page);
    await page.reload();
    await expect(page.getByRole("button", { name: /Lower A, change/ })).toBeVisible();
  } finally {
    await page.close();
  }
});
