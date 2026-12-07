import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createHash } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { company } from "../../src/config/company";
import { expectFooterArtwork, fouxerLogoPath, themes } from "./artwork";

const screens = [
  { id: "contact", route: "/contact", status: 200, heading: "Contact " + company.name },
  { id: "about", route: "/about", status: 200, heading: "About " + company.product },
  { id: "404", route: "/no-such-venue", status: 404, heading: "Page not found" },
  { id: "500", route: "/500", status: 500, heading: "Something went wrong" },
] as const;

for (const theme of themes) {
  for (const screen of screens) {
    test(screen.id + " provides accessible company support in " + theme, async ({ page }, info) => {
      expect((await page.goto(screen.route))?.status()).toBe(screen.status);
      await expect(page.getByRole("heading", { name:screen.heading, exact:true })).toBeVisible();
      await expect(page.getByRole("link", { name:company.brandName, exact:true })).toHaveAttribute("href", "/");
      const footer = page.getByRole("contentinfo");
      await expect(footer.getByText("A " + company.name + " product")).toBeVisible();
      await expectFooterArtwork(page, theme);
      for (const href of [company.tel,company.mailto,company.whatsapp,company.website]) {
        await expect(footer.locator('a[href="' + href + '"]')).toBeVisible();
      }
      if (screen.id === "about") {
        await expect(page.getByRole("link", { name:company.product + " is built by " + company.name })).toHaveAttribute("href", company.website);
      }
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);
      const result = await new AxeBuilder({ page }).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]).analyze();
      expect(result.violations).toEqual([]);
      if (process.env.BOOKEY_CAPTURE_DIR) {
        await mkdir(process.env.BOOKEY_CAPTURE_DIR, { recursive:true });
        const suffix = theme === "light" ? "-light" : "";
        await page.screenshot({ path:path.join(process.env.BOOKEY_CAPTURE_DIR, info.project.name + "-" + screen.id + suffix + ".jpg"),
          quality:78, fullPage:true, animations:"disabled" });
      }
    });
  }
}

test("landing exposes approved company data, DEMO labels and original brand assets", async ({ page, request }) => {
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  await expect(footer.locator('a[href="' + company.tel + '"]')).toContainText(company.phone);
  await expect(footer.locator('a[href="' + company.mailto + '"]')).toContainText(company.email);
  await expect(page.getByText(/DEMO · Fictional venues/)).toBeVisible();
  await expect(page.locator('meta[name="publisher"]')).toHaveAttribute("content", company.name);
  expect(await page.locator(".image-loading").evaluate(el => getComputedStyle(el).backgroundImage)).toContain("/brand/bookey-emblem.svg");
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest.name).toBe(company.brandName);
  expect(manifest.icons.map((i: { sizes:string; purpose:string }) => [i.sizes,i.purpose])).toEqual([
    ["192x192","any"],["512x512","any"],["512x512","maskable"],
  ]);
  for (const icon of manifest.icons) {
    const response = await request.get(icon.src);
    expect(response.status()).toBe(200);
    const png = await response.body();
    expect(png.subarray(1,4).toString()).toBe("PNG");
    expect(png.readUInt32BE(16) + "x" + png.readUInt32BE(20)).toBe(icon.sizes);
  }
  const favicon = page.locator('link[rel="icon"][href="/brand/bookey-emblem.svg"]');
  await expect(favicon).toHaveCount(1);
  const artwork = await request.get(fouxerLogoPath);
  expect(artwork.status()).toBe(200);
  expect(artwork.headers()["content-type"]).toContain("image/jpeg");
  // Digest of the original supplied in 4180663.
  expect(createHash("sha256").update(await artwork.body()).digest("hex"))
    .toBe("c763aee60b5e5fd47116d8438e3b3c230b345ba2fcdac9d7432f01c174ecf35e");
});
