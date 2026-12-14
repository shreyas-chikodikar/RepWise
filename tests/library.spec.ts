import { expect, type Page } from "@playwright/test";
import { checkAccessibility, checkWidth, screenshot, test } from "./browser";

const origin = "http://127.0.0.1:4174";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const link = (page: Page, name: string) => page.getByRole("link", { name, exact: true });
const saved = (page: Page) =>
  expect(page.getByText("Saved on this device", { exact: true })).toBeVisible();
async function picker(page: Page, name: string) {
  await button(page, "Start empty workout").click();
  await button(page, "Add exercise").click();
  await page.getByLabel("Search exercises").fill(name);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: new RegExp(name) })
    .first()
    .click();
  await button(page, "Skip check-in").click();
}
async function equipment(page: Page, name: string, increment?: string) {
  await button(page, "Add equipment").click();
  await page.getByLabel("Machine or setup name").fill(name);
  if (increment) {
    await page.getByLabel("Load increment (kg)").fill("-1");
    await button(page, "Save equipment").click();
    await expect(page.getByRole("alert")).toContainText("positive increment");
    await page.getByLabel("Load increment (kg)").fill(increment);
    await page.getByLabel("Setup notes").fill("Seat 4");
  }
  await button(page, "Save equipment").click();
  await expect(page.getByText(`${name} · Default`)).toBeVisible();
}
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
test("search, filters, prescribed alternatives, keyboard, availability, mobile reflow and axe", async ({
  page,
}) => {
  await page.goto(`${origin}/train`);
  await link(page, "Exercise library").press("Enter");
  await expect(page.getByRole("heading", { name: "Exercise library" })).toBeFocused();
  await button(page, "Available only").press("Enter");
  await expect(page.getByText("116 of 116 exercises")).toBeVisible();
  await page.getByRole("combobox", { name: "Muscle", exact: true }).selectOption("Chest");
  await page.getByRole("combobox", { name: "Equipment", exact: true }).selectOption("Machine");
  await page.getByLabel("Search exercises").fill("press");
  await screenshot(page, "library", false);
  await checkAccessibility(page);
  const chest = page.getByRole("button", { name: /^Machine chest press/ });
  await chest.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Flat DB press", { exact: false })).toBeVisible();
  await expect(dialog.getByText("Incline DB press", { exact: false })).toBeVisible();
  await checkAccessibility(page);
  await screenshot(page, "library-profile", false);
  await page.getByLabel("Favourite", { exact: true }).check();
  await expect(page.getByLabel("Favourite", { exact: true })).toBeChecked();
  await page.getByLabel("Available", { exact: true }).uncheck();
  await expect(page.getByLabel("Available", { exact: true })).not.toBeChecked();
  await page.keyboard.press("Escape");
  await expect(chest).toBeFocused();
  await page.reload();
  await button(page, "Favourites").click();
  await expect(page.getByText("0 of 116 exercises")).toBeVisible();
  await button(page, "Available only").click();
  await expect(page.getByText("1 of 116 exercises")).toBeVisible();
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addStyleTag({ content: "html{font-size:200%!important}" });
  await checkWidth(page);
  await chest.click();
  await checkWidth(page);
  await expect
    .poll(() => dialog.evaluate((d) => d.scrollWidth - d.clientWidth))
    .toBeLessThanOrEqual(1);
  await dialog.getByRole("button", { name: /Incline DB press/ }).click();
  await expect(page.getByRole("dialog", { name: "Incline DB press" })).toBeVisible();
  await button(page, "Add equipment").click();
  await checkWidth(page);
  await checkAccessibility(page);
});

test("custom timed exercise can be created and logged offline with an unknown increment", async ({
  page,
  context,
}) => {
  await page.goto(`${origin}/settings`);
  await expect(page.getByText("Offline ready")).toBeVisible();
  await context.setOffline(true);
  await page.goto(`${origin}/train/library`);
  await button(page, "Custom exercise").click();
  await checkAccessibility(page);
  await page.getByLabel("Exercise name").fill("Side plank");
  await button(page, "Create exercise").click();
  await expect(page.getByRole("alert")).toContainText("different name");
  await page.getByLabel("Exercise name").fill("Wall hold");
  await page.getByLabel("Equipment type").selectOption("Bodyweight");
  await page.getByLabel("Primary muscle").selectOption("Quads");
  await button(page, "Glutes").click();
  await page.getByLabel("Target unit").selectOption("seconds");
  await button(page, "Create exercise").click();
  await expect(page.getByRole("dialog", { name: "Wall hold" })).toContainText(
    "Time then difficulty",
  );
  await page.reload();
  await button(page, "Custom").click();
  await expect(page.getByText("1 of 117 exercises")).toBeVisible();
  await link(page, "Back to Train").click();
  await picker(page, "Wall hold");
  await expect(page.getByText("Leave weight blank for no added load.")).toBeVisible();
  await expect(page.getByText(/Suggested ·/)).not.toContainText("kg");
  await page.getByLabel("Weight (kg)").fill("0");
  await page.getByLabel("Seconds", { exact: true }).fill("32");
  await page.getByRole("radio", { name: "Unsure" }).press("Space");
  await button(page, "Complete set").click();
  await expect(page.getByText(/0 kg × 32 seconds · RIR Unsure/).first()).toBeVisible();
  await page.reload();
  await expect(page.getByText("All planned sets logged")).toBeVisible();
});

test("two machines stay separate through offline reload, increment entry, Undo, save and history", async ({
  page,
  context,
}) => {
  await page.goto(`${origin}/settings`);
  await expect(page.getByText("Offline ready")).toBeVisible();
  await context.setOffline(true);
  await page.goto(`${origin}/train/library`);
  await page.getByLabel("Search exercises").fill("Dedicated row machine");
  await page.getByRole("button", { name: /^Dedicated row machine/ }).click();
  await equipment(page, "North", "2,5");
  await equipment(page, "South");
  await button(page, "Close").click();
  await link(page, "Back to Train").click();
  await picker(page, "Dedicated row machine");
  const machine = page.getByRole("combobox", { name: "Equipment" });
  const weight = page.getByLabel("Weight (kg)", { exact: true });
  await expect(machine.locator("option:checked")).toHaveText("South");
  await expect(page.getByText(/Increment unknown/)).toBeVisible();
  await weight.fill("50");
  await machine.selectOption({ label: "North" });
  await expect(weight).toHaveValue("");
  await expect(page.getByText("Seat 4")).toBeVisible();
  await expect(page.getByText(/Use 0 kg for bodyweight/)).toHaveCount(0);
  await weight.fill("35");
  await button(page, "+2.5 kg").click();
  await saved(page);
  await page.reload();
  await expect(weight).toHaveValue("37.5");
  await expect(machine.locator("option:checked")).toHaveText("North");
  await checkWidth(page);
  await checkAccessibility(page);
  await screenshot(page, "equipment", false);
  await page.getByLabel("Reps", { exact: true }).fill("8");
  await page
    .getByRole("group", { name: "Reps in reserve (RIR)" })
    .locator("label")
    .filter({ hasText: "Unsure" })
    .click();
  await button(page, "Complete set").click();
  await expect(page.getByText(/37.5 kg × 8 reps \(last set\)/)).toBeVisible();
  await button(page, "Undo").click();
  await expect(weight).toHaveValue("37.5");
  await button(page, "Complete set").click();
  await expect(page.getByText(/37.5 kg × 8 reps \(last set\)/)).toBeVisible();
  await machine.selectOption({ label: "South" });
  await expect(page.getByText(/Suggested ·/)).not.toContainText("kg");
  await expect(button(page, "+2.5 kg")).toHaveCount(0);
  await weight.fill("50");
  await page.getByLabel("Reps", { exact: true }).fill("10");
  await page
    .getByRole("group", { name: "Reps in reserve (RIR)" })
    .locator("label")
    .filter({ hasText: "Unsure" })
    .click();
  await button(page, "Complete set").click();
  await expect(page.getByText(/Set 2 saved/)).toBeVisible();
  await button(page, "Review workout").click();
  await button(page, "Save partial workout").click();
  await link(page, "Train").click();
  await link(page, "Exercise library").click();
  await button(page, "Previously used").click();
  await expect(page.getByText("1 of 116 exercises")).toBeVisible();
  await page.getByRole("button", { name: /Dedicated row machine/ }).click();
  await expect(page.getByText(/37.5 kg × 8 reps · RIR Unsure · North/)).toBeVisible();
  await expect(page.getByText(/50 kg × 10 reps · RIR Unsure · South/)).toBeVisible();
  await page.getByText("Personal records").first().click();
  await expect(page.getByText("Heaviest load", { exact: false }).first()).toBeVisible();
  await page
    .getByRole("heading", { name: "Performance history" })
    .evaluate((element) => element.scrollIntoView());
  await screenshot(page, "exercise-history", false);
  await checkAccessibility(page);
  await button(page, "Close").click();
  await link(page, "Back to Train").click();
  await picker(page, "Dedicated row machine");
  await expect(page.getByText(/No matching set yet/)).toBeVisible();
  await machine.selectOption({ label: "North" });
  await expect(page.getByText(/Previous workout · 37.5 kg/)).toBeVisible();
  await link(page, "Exercise details & equipment").click();
  await button(page, "Close").click();
  await expect(machine.locator("option:checked")).toHaveText("North");
});
