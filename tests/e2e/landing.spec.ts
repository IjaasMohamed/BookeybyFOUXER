import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { company } from "../../src/config/company";
import { expectFooterArtwork, themes } from "./artwork";

test("guest can share a destination and sport and change either filter", async ({ page }) => {
  expect((await page.goto("/"))?.status()).toBe(200);
  await expect(page).toHaveTitle(company.brandName);
  await page.getByRole("link", { name: "Explore demo inventory" }).click();
  await expect(page.getByText("South court · Futsal")).toBeVisible();
  await page.getByText("Sample rate and format").click();
  await expect(page.getByText("LKR 4,500 / hour")).toBeVisible();
  await page.getByLabel("Destination").fill("Galle");
  await page.getByRole("button", { name: "Search units" }).click();
  await expect(page).toHaveURL(/destination=Galle&sport=futsal/);
  await page.reload();
  await expect(page.getByText("Covered court · Futsal")).toBeVisible();
  await page.getByRole("combobox", {name:"Sport",exact:true}).selectOption("snooker");
  await page.getByRole("button", { name: "Search units" }).click();
  await expect(page.getByRole("status").filter({hasText:"No matching units"})).toBeVisible();
});

for (const theme of themes) {
  test(theme + " theme fits the viewport and passes axe", async ({ page }, info) => {
    await page.goto("/");
    await expectFooterArtwork(page, theme);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByRole("heading", { name: /Find your.*next game/i })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);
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

for (const theme of themes) {
  test(theme + " search results support reduced motion, fit the viewport and pass axe", async ({page}, info) => {
    const errors: string[] = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", message => { if(message.type() === "error") errors.push(message.text()); });
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.goto("/search?source=demo&destination=Colombo&sport=futsal");
    await expectFooterArtwork(page, theme);
    await expect(page.getByRole("heading",{name:"1 matching unit"})).toBeVisible();
    await expect(page.getByText("South court · Futsal")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);
    const audit = await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]).analyze();
    expect(audit.violations).toEqual([]);
    expect(errors).toEqual([]);
    const dir = process.env.BOOKEY_DISCOVERY_CAPTURE;
    if(dir) {
      await mkdir(dir,{recursive:true});
      await page.screenshot({path:path.join(dir,info.project.name+"-search-"+theme+".png")});
    }
  });
}

test("a pending search announces loading before navigation finishes", async ({page}) => {
  await page.goto("/search?source=demo&sport=futsal");
  // Hold the document in place so the outgoing page's live region can be inspected.
  await page.getByRole("search").evaluate(form => form.addEventListener("submit", e => e.preventDefault(), {once:true}));
  await page.getByLabel("Destination").fill("Galle");
  await page.getByRole("button", {name:"Search units"}).click();
  await expect(page.getByRole("status").filter({hasText:"Searching inventory…"})).toBeVisible();
  await page.getByRole("button", {name:"Search units"}).click();
  await expect(page.getByText("Covered court · Futsal")).toBeVisible();
});

test("unavailable inventory is distinguishable from an invalid filter", async ({page}) => {
  await page.goto("/search?destination=Kandy&sport=unknown");
  await expect(page.getByText(/Check your search/)).toBeVisible();
  await page.goto("/search?destination=Kandy&sport=snooker");
  await expect(page.getByText(/Live inventory is unavailable/)).toBeVisible();
});

test("keyboard focus reaches the content and search controls", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  expect(await skip.evaluate(el => getComputedStyle(el).outlineStyle)).toBe("solid");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Destination")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("combobox", {name:"Sport",exact:true})).toBeFocused();
  await page.keyboard.press("Tab");
  for (const name of ["Play date", "Start in Colombo"]) {
    const input = page.getByLabel(name, {exact:true});
    await expect(input).toBeFocused();
    // Native date and time fields expose multiple keyboard segments.
    for (let i=0; i<6 && await input.evaluate(el=>el===document.activeElement); i++)
      await page.keyboard.press("Tab");
  }
  await expect(page.getByRole("button", {name:"Search units"})).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", {name:"Explore venues"})).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#venues")).toBeFocused();

});

test("reduced motion keeps the primary route immediately usable", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const explore = page.getByRole("link", { name: "Explore venues" });
  await expect(explore).toBeVisible();
  await explore.click();
  await expect(page.getByRole("heading", { name: "Find a place to play" })).toBeInViewport();
  expect(await explore.locator("..").evaluate(el => getComputedStyle(el).transform)).toBe("none");
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("renders the filtered units and submits the search with no scripts", async ({ page }) => {
    await page.goto("/search?source=demo&destination=Colombo&sport=futsal");
    await expect(page.getByText("South court · Futsal")).toBeVisible();
    await page.getByLabel("Destination").fill("Galle");
    await page.getByRole("button", {name:"Search units"}).click();
    await expect(page.getByText("Covered court · Futsal")).toBeVisible();
  });
});
