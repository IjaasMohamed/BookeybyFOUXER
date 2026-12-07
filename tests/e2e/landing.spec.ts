import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("serves the built landing page", async ({ page }) => {
  expect((await page.goto("/"))?.status()).toBe(200);
  await expect(page).toHaveTitle("Bookey by FOUXER");
  await expect(page.getByRole("main")).toBeVisible();
});

test("meets automated WCAG A/AA checks", async ({ page }) => {
  await page.goto("/");
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations).toEqual([]);
});
