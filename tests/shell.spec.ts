import { expect } from "@playwright/test";
import { checkAccessibility, checkWidth, screenshot, test } from "./browser";

test("navigation, focus, Settings and history", async ({ page }) => {
  await page.goto("/");
  const primary = page.getByRole("navigation", { name: "Primary" });
  const heading = page.getByRole("heading", { level: 1 });
  await expect(primary.getByRole("link")).toHaveCount(4);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  for (const destination of ["Train", "History", "Insights", "Home"]) {
    const link = primary.getByRole("link", { name: destination });
    await link.focus();
    await page.keyboard.press("Enter");
    await expect(heading).toHaveText(destination);
    await expect(heading).toBeFocused();
    await expect(page).toHaveTitle(`${destination} · RepWise`);
    await expect(link).toHaveAttribute("aria-current", "page");
    await expect(link).toHaveCSS("background-color", "rgb(33, 58, 62)");
  }
  await page.goBack();
  await expect(heading).toHaveText("Insights");
  await page.goForward();
  await expect(heading).toHaveText("Home");
  await primary.getByText("Train").click();
  const settings = page.getByRole("link", { name: "Settings" });
  await settings.click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(heading).toBeFocused();
  await expect(primary.locator("[aria-current]")).toHaveCount(0);
  await checkAccessibility(page);
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/train$/);
  await expect(settings).toBeFocused();
  await page.goto("/settings");
  await page.getByRole("button", { name: "Back" }).click();
  await expect(heading).toHaveText("Home");
});

test("shell layout adapts to portrait, landscape, wide screens and enlarged text", async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
  for (const width of [320, 360, 390, 430, 768, 844, 1024, 1440]) {
    const height = width === 844 ? 390 : width === 390 ? 844 : 900;
    await page.setViewportSize({ width, height });
    await checkWidth(page);
    await expect(page.getByRole("time")).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "Home preview" })).toBeInViewport({
      ratio: 1,
    });
    const nav = await page.getByRole("navigation").boundingBox();
    if (!nav) throw Error("Missing navigation");
    if (width >= 1024) expect(nav.y).toBeLessThan(60);
    else {
      expect(nav.y + nav.height).toBeCloseTo(height, 0);
      const main = await page.getByRole("main").boundingBox();
      if (!main) throw Error("Missing content");
      expect(main.y + main.height).toBeLessThanOrEqual(nav.y);
    }
    for (const link of await page.getByRole("navigation").getByRole("link").all()) {
      const box = await link.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(48);
      expect(box?.width).toBeGreaterThanOrEqual(48);
    }
    if ([320, 390, 768, 844, 1440].includes(width)) await screenshot(page, `shell-${width}`);
    if ([320, 1440].includes(width)) await checkAccessibility(page);
  }
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addStyleTag({ content: "html {font-size:200%}" });
  await checkWidth(page);
  await expect(page.getByRole("time")).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "Home preview" })).toBeInViewport({ ratio: 1 });
  await screenshot(page, "shell-enlarged");
});

test("touch navigation reaches both previews", async ({ browser, baseURL }) => {
  const page = await browser.newPage({
    baseURL,
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  try {
    await page.goto("/");
    await page.getByRole("link", { name: "History" }).tap();
    await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
    await page.getByRole("link", { name: "Component preview" }).tap();
    await page.getByRole("button", { name: "Open sheet" }).tap();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await screenshot(page, "sheet-390", false);
    await dialog.getByText("Large").tap();
    await dialog.getByRole("button", { name: "Apply size" }).tap();
    await expect(page.getByText("Selected size · Large")).toBeVisible();
    await page.getByRole("link", { name: "Style preview" }).tap();
    await expect(page.getByRole("heading", { name: "Style preview" })).toBeVisible();
    await page.getByRole("link", { name: "Back to components" }).tap();
    await page.getByRole("link", { name: "Back to Home" }).tap();
    await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
  } finally {
    await page.close();
  }
});

test("production deep links, refresh, unavailable previews and recovery", async ({ page }) => {
  const origin = "http://127.0.0.1:4174";
  for (const path of ["train", "history", "insights", "settings"]) {
    await page.goto(`${origin}/${path}`);
    await page.reload();
    await expect(page.getByRole("heading", { name: new RegExp(`^${path}$`, "i") })).toBeVisible();
  }
  for (const path of ["dev/styles", "dev/components", "missing"]) {
    await page.goto(`${origin}/${path}`);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await page.getByRole("link", { name: "Go to Home" }).click();
    await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await screenshot(page, "production-390");
});
