import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { company } from "../../src/config/company";

test("serves discovery and filters the sample venues", async ({ page }) => {
  expect((await page.goto("/"))?.status()).toBe(200);
  await expect(page).toHaveTitle(company.brandName);
  await page.getByRole("link", { name: "Explore venues" }).click();
  await expect(page).toHaveURL(/#venues$/);
  const cards = page.locator(".venue-card:visible");
  await expect(cards).toHaveCount(5);
  await page.getByRole("radio", { name: "Gaming" }).check();
  await expect(cards).toHaveCount(3);
  await page.getByText("Hillline Arcade").click();
  await expect(page.getByText("LKR 900 / hour")).toBeVisible();
  await page.getByRole("radio", { name: "Futsal" }).check();
  await expect(cards).toHaveCount(2);
  await expect(page.getByText("Hillline Arcade")).toBeHidden();
});

for (const theme of ["dark", "light"] as const) {
  test(theme + " theme fits the viewport and passes axe", async ({ page }, info) => {
    await page.goto("/");
    if (theme === "light") await page.getByRole("checkbox", { name: "Light theme" }).check();
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByRole("heading", { name: /Find your.*next game/i })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);
    const themeColor = await page.locator("body").evaluate(el => getComputedStyle(el).backgroundColor);
    expect(themeColor).toBe(theme === "light" ? "rgb(251, 246, 236)" : "rgb(11, 37, 69)");
    const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(result.violations).toEqual([]);
    const output = process.env.BOOKEY_CAPTURE_DIR;
    if (output) {
      await page.locator(".feature img").evaluate(el => (el as HTMLImageElement).decode());
      await page.locator("body").click({ position: { x: 1, y: 1 } });
      await mkdir(output, { recursive: true });
      await page.screenshot({ path: path.join(output, info.project.name + "-" + theme + ".jpg"), fullPage: true, quality: 84, animations: "disabled" });
    }
  });
}

test("keyboard focus reaches the content and venue disclosure", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  expect(await skip.evaluate(el => getComputedStyle(el).outlineStyle)).toBe("solid");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await page.getByRole("link", { name: "Explore venues" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { name: "All venues" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByText("South court")).toBeVisible();
});

test("reduced motion keeps the primary route immediately usable", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const explore = page.getByRole("link", { name: "Explore venues" });
  await expect(explore).toBeVisible();
  await explore.click();
  await expect(page.getByRole("heading", { name: "Venue directory" })).toBeInViewport();
  expect(await explore.locator("..").evaluate(el => getComputedStyle(el).transform)).toBe("none");
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("reads the SSR directory and opens native details", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Explore venues" }).click();
    await page.getByText("Floodlight Five", { exact: true }).last().click();
    await expect(page.getByText("South court")).toBeVisible();
  });
});
