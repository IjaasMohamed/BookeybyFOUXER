import { expect, type Page } from "@playwright/test";

export const themes = ["dark", "light"] as const;
export const fouxerLogoPath = "/brand/fouxer-logo.jpg";

export async function expectFooterArtwork(page: Page, theme: (typeof themes)[number]) {
  await page.getByRole("checkbox", { name: "Light theme" }).setChecked(theme === "light");
  await expect(page.locator("body")).toHaveCSS(
    "background-color", theme === "light" ? "rgb(251, 246, 236)" : "rgb(11, 37, 69)",
  );

  const footer = page.getByRole("contentinfo");
  const logo = footer.getByRole("img", { name: "FOUXER", exact: true }).and(footer.locator("img"));
  await expect(logo).toBeVisible();
  await expect(logo).toHaveAttribute("src", fouxerLogoPath);
  await logo.scrollIntoViewIfNeeded();
  const decoded = await logo.evaluate(async (image: HTMLImageElement) => {
    await image.decode();
    return { path: new URL(image.currentSrc).pathname, width: image.naturalWidth, height: image.naturalHeight };
  });
  expect(decoded).toEqual({ path: fouxerLogoPath, width: 462, height: 462 });
  await page.evaluate(() => window.scrollTo(0, 0));
}
