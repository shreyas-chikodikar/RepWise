import { join } from "node:path";
import process from "node:process";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test as base } from "@playwright/test";

export async function checkAccessibility(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    result.violations.map(({ id, nodes }) => [id, nodes.map((n) => [n.target, n.failureSummary])]),
  ).toEqual([]);
}

export async function checkWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  );
}

export const test = base.extend({
  page: async ({ page }, use) => {
    const issues: string[] = [];
    page.on("pageerror", (error) => issues.push(error.message));
    page.on("console", (message) => {
      if (["warning", "error"].includes(message.type())) issues.push(message.text());
    });
    page.on("request", (request) => {
      if (/^https?:/.test(request.url()) && new URL(request.url()).hostname !== "127.0.0.1")
        issues.push(request.url());
    });
    page.on("response", (response) => {
      if (response.status() >= 400) issues.push(response.url());
    });

    await use(page);
    expect(issues).toEqual([]);
  },
});

export async function screenshot(page: Page, name: string, fullPage = true) {
  if (process.env.REPWISE_SCREENSHOTS) {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: join(process.env.REPWISE_SCREENSHOTS, `${name}.png`),
      fullPage,
      animations: "disabled",
    });
  }
}
