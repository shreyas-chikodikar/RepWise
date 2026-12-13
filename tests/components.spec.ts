import { expect } from "@playwright/test";
import { checkAccessibility, checkWidth, screenshot, test } from "./browser";

test.beforeEach(async ({ page }) => {
  await page.goto("/dev/components");
  await expect(page.getByRole("heading", { name: "Component preview" })).toBeVisible();
});

test("component preview reflows and passes automated accessibility checks", async ({ page }) => {
  test.setTimeout(60000);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await checkWidth(page);
    await screenshot(page, `components-${width}`);
    if (width === 320 || width === 1440) await checkAccessibility(page);
  }
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addStyleTag({ content: "html {font-size:200%}" });
  await checkWidth(page);
  await screenshot(page, "components-enlarged");
});

test("validation, labels, notification, and selections", async ({ page }) => {
  const submit = page.getByRole("button", { name: "Check fields" });
  await submit.click();
  const name = page.getByRole("textbox", { name: "Name" });
  await expect(name).toBeFocused();
  await expect(name).toHaveAccessibleDescription("Enter a name.");
  await name.fill("Example");
  const count = page.getByRole("spinbutton", { name: "Count" });
  await count.fill("0");
  await expect(count).toHaveAttribute("aria-invalid", "true");
  await submit.click();
  await expect(count).toBeFocused();
  await checkAccessibility(page);
  await count.fill("12");
  await submit.click();
  await expect(page.getByRole("status")).toHaveText("Both sample fields are valid.");
  await page.getByRole("button", { name: "Dismiss notification" }).click();
  await expect(submit).toBeFocused();
  const chip = page.getByRole("button", { name: "Lower" });
  await chip.press("Space");
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("checkbox", { name: "Include a note" }).check();
  await page.getByRole("switch", { name: "Show details" }).press("Space");
  await expect(page.getByRole("switch")).not.toBeChecked();
  await page.getByRole("button", { name: "Increase progress" }).click();
  await expect(page.getByRole("progressbar")).toHaveJSProperty("value", 70);
  await page.getByText("Loading", { exact: true }).click();
  await expect(page.getByText("Loading items…")).toBeVisible();
  await page.getByText("Error", { exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Unable to load");
  await page.getByRole("button", { name: "Clear error" }).click();
  await expect(page.getByText("No items")).toBeVisible();
});

test("dialog, sheet, focus containment, cancellation and confirmation", async ({ page }) => {
  const open = page.getByRole("button", { name: "Open sheet" });
  await open.press("Enter");
  const sheet = page.getByRole("dialog", { name: "Sample size" });
  await expect(sheet.getByRole("button", { name: "Close" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(sheet.getByRole("radio", { name: "Medium" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await checkAccessibility(page);
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
  await expect(page.getByText("Selected size · Medium")).toBeVisible();
  await page.getByRole("textbox").fill("Example");
  const reset = page.getByRole("button", { name: "Reset samples" });
  await reset.click();
  const dialog = page.getByRole("dialog", { name: "Reset samples?" });
  await expect(dialog).toBeVisible();
  await screenshot(page, "confirmation", false);
  await checkAccessibility(page);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(reset).toBeFocused();
  await expect(page.getByRole("textbox")).toHaveValue("Example");
  await reset.click();
  await dialog.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(reset).toBeFocused();
  await expect(page.getByRole("textbox")).toHaveValue("");
  await expect(page.getByRole("status")).toHaveText("Sample controls reset.");
});
