import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { expect } from "@playwright/test";
import { checkAccessibility, checkWidth, test } from "./browser";

test("preview reflows and uses local variable fonts", async ({ page }) => {
  test.setTimeout(60000);
  await page.goto("/dev/styles");
  await expect(page.getByRole("heading", { name: "Style preview" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Style preview" })).toHaveCSS(
    "font-weight",
    "800",
  );
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return Array.from(document.fonts)
      .filter((f) => f.status === "loaded")
      .map((f) => f.family);
  });
  expect(fonts).toEqual(expect.arrayContaining(["Manrope", "Roboto"]));
  for (const width of [320, 360, 390, 430, 768, 844, 1024, 1440]) {
    await page.setViewportSize({ width, height: width === 844 ? 390 : 900 });
    await checkWidth(page);
    const small = await page.locator("button, label").evaluateAll((elements) =>
      elements
        .filter((el) => {
          const { width, height } = el.getBoundingClientRect();
          return width < 48 || height < 48;
        })
        .map((el) => el.textContent),
    );
    expect(small).toEqual([]);
    if ([320, 390, 1440].includes(width)) {
      if (process.env.REPWISE_SCREENSHOTS) {
        await page.screenshot({
          path: join(process.env.REPWISE_SCREENSHOTS, `repwise-${width}.png`),
          fullPage: true,
        });
      }
      await checkAccessibility(page);
    }
  }
  // A 1280px-wide desktop at 200% zoom has a 640 CSS px layout viewport.
  await page.setViewportSize({ width: 640, height: 400 });
  await checkWidth(page);
  await page.addStyleTag({ content: "html { font-size: 200% }" });
  for (const width of [640, 390, 320]) {
    await page.setViewportSize({ width, height: 700 });
    await checkWidth(page);
    if (width === 320 && process.env.REPWISE_SCREENSHOTS) {
      await page.screenshot({
        path: join(process.env.REPWISE_SCREENSHOTS, "repwise-large-text.png"),
        fullPage: true,
      });
    }
  }
});

test.describe("phone interactions", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("touch changes the preview and reload restores its defaults", async ({ page }) => {
    await page.goto("/dev/styles");
    await page.locator("label").filter({ hasText: "lb" }).tap();
    await expect(page.getByRole("radio", { name: "lb" })).toBeChecked();
    const toggle = page.getByRole("button", { name: "Complete", exact: true });
    await toggle.tap();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(page.getByRole("radio", { name: "kg" })).toBeChecked();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await checkWidth(page);
  });
});

test("keyboard, reduced motion and local-only sample state", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          document.body.dataset.copied = text;
        },
      },
    });
  });
  await page.goto("/dev/styles");
  const copy = page.getByRole("button", { name: /Copy Aqua Splash/ });
  await expect(copy).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(copy).toBeFocused();
  await expect(copy).toHaveCSS("outline-style", "solid");
  await expect(copy).toHaveCSS("transition-duration", "0s");
  await page.keyboard.press("Enter");
  await expect(page.locator("body")).toHaveAttribute("data-copied", "#85CED1");
  await expect(page.getByRole("status")).toHaveText("Copied #85CED1");
  for (let i = 0; i < 7; i++) await page.keyboard.press("Tab");
  const kg = page.getByRole("radio", { name: "kg" });
  await expect(kg).toBeFocused();
  await expect(page.locator("label").filter({ has: kg })).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "lb" })).toBeChecked();
  await expect(page.getByText("181.9", { exact: false })).toBeVisible();
  await page.keyboard.press("Tab");
  const complete = page.getByRole("button", { name: "Complete", exact: true });
  await expect(complete).toBeFocused();
  await page.keyboard.press("Space");
  await expect(complete).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Disabled" })).toBeDisabled();
  await checkAccessibility(page);
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(kg).toBeChecked();
  await expect(complete).toHaveAttribute("aria-pressed", "false");
});

test("production serves the shell and omits development previews", async ({ page }) => {
  for (const file of readdirSync("dist/assets")) {
    expect(file).not.toMatch(/StylePreview|ComponentPreview|homeExamples|wave/);
    if (/\.(js|css)$/.test(file)) {
      const source = readFileSync(join("dist/assets", file), "utf8");
      expect(
        /Style preview|Copy unavailable|Component preview|16 kg per hand|Home preview|59rem\)\{[^}]*grid-cols-7/.test(
          source,
        ),
      ).toBe(false);
    }
  }
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("http://127.0.0.1:4174/");
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Component preview" })).toHaveCount(0);
  await expect(page.getByRole("navigation")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Choose your next workout" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Home preview" })).toHaveCount(0);
  await checkWidth(page);
  await checkAccessibility(page);
});
