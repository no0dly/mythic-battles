import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "../support/accounts";

const MOBILE_VIEWPORT = { width: 390, height: 844 };
const DESKTOP_VIEWPORT = { width: 1280, height: 800 };

const LABELS = {
  en: { collection: "Collection", showAll: "Show all expansions" },
  ru: { collection: "Коллекция", showAll: "Показать все дополнения" },
} as const;

async function shot(page: Page, name: string) {
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

async function collectionSection(page: Page, lang: keyof typeof LABELS) {
  await page.goto(`/profile?lng=${lang}#collection`);
  const heading = page.getByText(LABELS[lang].collection, { exact: true }).first();
  await expect(heading).toBeVisible();
  const section = page.locator("#collection");
  await expect(section.getByRole("checkbox").first()).toBeVisible({ timeout: 15_000 });
  await heading.scrollIntoViewIfNeeded();
  return section;
}

test("collection on profile and origins on draft settings", async ({ page }) => {
  await page.setViewportSize(DESKTOP_VIEWPORT);
  await signInAs(page, "a");

  for (const lang of ["en", "ru"] as const) {
    const section = await collectionSection(page, lang);
    await section.screenshot({ path: test.info().outputPath(`01-collection-${lang}-desktop.png`) });
  }

  await page.goto("/draft-settings?lng=en");
  await expect(page.getByText(LABELS.en.showAll)).toBeVisible();
  await expect(page.getByText("Loading...")).toHaveCount(0, { timeout: 15_000 });
  await shot(page, "02-draft-settings-en-desktop");

  await page.setViewportSize(MOBILE_VIEWPORT);
  await collectionSection(page, "ru");
  await page.screenshot({ path: test.info().outputPath("03-collection-ru-mobile.png") });
});
