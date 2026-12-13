import { expect, type Page } from "@playwright/test";
import { checkAccessibility, checkWidth, screenshot, test } from "./browser";

const production = "http://127.0.0.1:4174";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const link = (page: Page, name: string) => page.getByRole("link", { name, exact: true });
async function swap(page: Page, name: string, other: string) {
  await button(page, `Swap ${name}`).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: new RegExp(other) }).check();
  await button(page, "Swap for today").click();
  await expect(dialog).toHaveCount(0);
}
async function choose(page: Page) {
  await page.goto(production);
  await page.getByRole("radio", { name: /Upper B/ }).check();
  await button(page, "Save next workout").click();
  await expect(button(page, "Upper B, change next workout")).toBeVisible();
  await link(page, "Train").click();
  await expect(link(page, "Preview workout")).toBeVisible();
}
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
});

test("Train previews all four plans without saving, cancels and independently undoes swaps", async ({
  page,
}) => {
  await choose(page);
  await checkAccessibility(page);
  await screenshot(page, "train-next");
  await link(page, "Preview workout").click();
  await expect(page.getByRole("listitem")).toHaveCount(9);
  await screenshot(page, "preview");
  await swap(page, "Incline DB press", "Machine chest press");
  await swap(page, "Pec deck", "DB fly");
  await expect(page.getByText(/Originally Incline DB press/)).toBeVisible();
  await expect(page.getByText(/Originally Pec deck/)).toBeVisible();
  await button(page, "Undo change to Incline DB press").click();
  await expect(button(page, "Swap Incline DB press")).toBeFocused();
  await expect(page.getByText(/Originally Incline DB press/)).toHaveCount(0);
  await expect(page.getByText(/Originally Pec deck/)).toBeVisible();
  await screenshot(page, "changed");
  await checkAccessibility(page);
  await page.goBack();
  await expect(button(page, "Resume workout")).toHaveCount(0);
  await link(page, "Preview workout").click();
  await expect(page.getByRole("heading", { name: "Pec deck" })).toBeVisible();
  await link(page, "Back to Train").click();
  for (const [name, count] of [
    ["Upper A", 8],
    ["Lower A", 6],
    ["Lower B", 7],
  ] as const) {
    await page.getByRole("link", { name: new RegExp(name) }).click();
    await expect(page.getByRole("listitem")).toHaveCount(count);
    await link(page, "Back to Train").click();
  }
  await link(page, "Home").click();
  await expect(button(page, "Upper B, change next workout")).toBeVisible();
});

test("offline preview becomes one persistent draft and optional omission stays local", async ({
  page,
  context,
}) => {
  await choose(page);
  await link(page, "Settings").click();
  await expect(page.getByText("Offline ready")).toBeVisible();
  await context.setOffline(true);
  await page.goto(`${production}/train/preview/lower-b`);
  await button(page, "Options for Glute machine").click();
  await page.getByRole("radio", { name: "Omit today" }).check();
  await button(page, "Omit for today").click();
  await expect(page.getByText("6 exercises · 16 sets")).toBeVisible();
  await swap(page, "Bulgarian split squat", "Single-leg press");
  await button(page, "Start workout").click();
  await expect(page.getByText("0 of 16 sets completed")).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await checkAccessibility(page);
  await screenshot(page, "draft");
  const url = page.url();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Single-leg press" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Glute machine" })).toHaveCount(0);
  await button(page, "Leave and resume later").click();
  await expect(button(page, "Start empty workout")).toHaveCount(0);
  await page.getByRole("link", { name: /Upper A/ }).click();
  await button(page, "Resume workout").click();
  await expect(page).toHaveURL(url);
  await button(page, "Discard workout").click();
  await page.keyboard.press("Escape");
  await expect(button(page, "Discard workout")).toBeFocused();
  await button(page, "Discard workout").click();
  await button(page, "Discard").click();
  await expect(link(page, "Preview workout")).toBeVisible();
  await page.getByRole("link", { name: /Lower B/ }).click();
  await expect(page.getByText("7 exercises · 18 sets")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Bulgarian split squat" })).toBeVisible();
  await page.goto(url);
  await expect(page.getByRole("alert")).toContainText("no longer open");
});

test("custom workout permits search and draft recovery without a selected rotation", async ({
  page,
}) => {
  await page.goto("/train");
  await button(page, "Start empty workout").click();
  await button(page, "Add exercise").click();
  await page.getByRole("textbox").fill("incline db press");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Incline DB press/ })
    .click();
  await page.getByRole("heading", { name: "Incline DB press" }).waitFor();
  await page.reload();
  await expect(page.getByText("1 exercise · 3 sets")).toBeVisible();
  await link(page, "Back to Train").click();
  await link(page, "Home").click();
  await expect(page.getByText("Custom workout")).toBeVisible();
  await button(page, "Resume workout").click();
  await expect(page.getByRole("heading", { name: "Incline DB press" })).toBeVisible();
  await button(page, "Discard workout").click();
  await button(page, "Discard").click();
  await expect(button(page, "Save next workout")).toBeDisabled();
});

test("editing applies only to future sessions and reset creates another revision", async ({
  page,
}) => {
  await choose(page);
  await link(page, "Preview workout").click();
  await button(page, "Start workout").click();
  await button(page, "Leave and resume later").click();
  await link(page, "Edit templates").click();
  await page.getByRole("link", { name: /Upper B/ }).click();
  await button(page, "Move Dedicated lat pulldown up").click();
  await button(page, "Edit Incline DB press").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox").selectOption({ label: "Machine chest press" });
  await dialog.getByLabel("Working sets").fill("4");
  await dialog.getByLabel("Min reps").fill("15");
  await button(page, "Apply changes").click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await dialog.getByLabel("Min reps").fill("9");
  await button(page, "Apply changes").click();
  await expect(page.getByText("9 exercises · 21 sets")).toBeVisible();
  await button(page, "Review changes").click();
  await checkAccessibility(page);
  await button(page, "Save template").click();
  await expect(page.getByText("Upper B saved as revision 2.")).toBeVisible();
  await page.reload();
  await expect(page.getByText(/4 × 9–12 reps/)).toBeVisible();
  await expect(page.getByRole("listitem").first()).toContainText("Dedicated lat pulldown");
  await page.goto(`${production}/train`);
  await button(page, "Resume workout").click();
  await expect(page.getByText("0 of 20 sets completed")).toBeVisible();
  await expect(page.getByRole("listitem").first()).toContainText("Incline DB press");
  await page.goto(`${production}/train/edit/upper-b`);
  await button(page, "Reset to baseline").click();
  await button(page, "Review changes").click();
  await button(page, "Save template").click();
  await expect(page.getByText("Upper B saved as revision 3.")).toBeVisible();
});

test("Train controls reflow and stay reachable with enlarged text", async ({ page }) => {
  test.setTimeout(60000);
  for (const path of ["train", "train/preview/upper-b", "train/edit/upper-b"]) {
    await page.goto(`/${path}`);
    await page
      .getByText(/9 exercises · 20 sets/)
      .first()
      .waitFor();
    for (const width of [320, 360, 390, 430, 768, 844, 1440]) {
      await page.setViewportSize({ width, height: width === 844 ? 390 : 844 });
      await checkWidth(page);
      const main = page.getByRole("main");
      expect(await main.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      if ([320, 390, 1440].includes(width))
        await screenshot(page, `${path.replaceAll("/", "-")}-${width}`);
      if (width === 320) await checkAccessibility(page);
    }
    await page.setViewportSize({ width: 320, height: 700 });
    await page.addStyleTag({ content: "html {font-size:200%}" });
    await checkWidth(page);
    expect(
      await page.getByRole("main").evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    if (path === "train") continue;
    await button(page, path.includes("edit") ? "Edit Side plank" : "Swap Side plank").click();
    await checkWidth(page);
    await checkAccessibility(page);
    await page.keyboard.press("Escape");
  }
});

test("a touch user can retry a failed Start with today's choices intact", async ({ browser }) => {
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 360, height: 740 },
  });
  try {
    await page.goto(`${production}/train/preview/upper-a`);
    await button(page, "Swap Ab-wheel rollout").tap();
    await page.getByRole("radio", { name: /Long-lever plank/ }).tap();
    await button(page, "Swap for today").tap();
    await page.evaluate(() => {
      const add = IDBObjectStore.prototype.add;
      IDBObjectStore.prototype.add = () => {
        IDBObjectStore.prototype.add = add;
        throw new DOMException("No space", "QuotaExceededError");
      };
    });
    await button(page, "Start workout").tap();
    await expect(page.getByRole("alert")).toContainText("Storage is full");
    await expect(page.getByText(/Originally Ab-wheel rollout/)).toBeVisible();
    await button(page, "Start workout").tap();
    await expect(page.getByText("Saved on this device", { exact: true })).toBeVisible();
    await expect(page.getByText(/2 × 20–40 sec · RIR/)).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Long-lever plank" })).toBeVisible();
  } finally {
    await page.close();
  }
});

test("two tabs starting different plans share one draft and one discard", async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  try {
    await Promise.all([page.goto("/train/preview/upper-a"), other.goto("/train/preview/lower-b")]);
    await Promise.all(
      [page, other].map((tab) => expect(button(tab, "Start workout")).toBeVisible()),
    );
    await Promise.all(
      [page, other].map((tab) =>
        tab.getByRole("button", { name: /^(Start|Resume) workout$/ }).click(),
      ),
    );
    await Promise.all([page, other].map((tab) => expect(tab).toHaveURL(/\/workout\//)));
    expect(page.url()).toBe(other.url());
    await button(page, "Discard workout").click();
    await button(page, "Discard").click();
    await expect(other.getByRole("alert")).toContainText("no longer open");
    await expect(button(page, "Start empty workout")).toBeVisible();
  } finally {
    await other.close();
  }
});
