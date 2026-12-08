import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "../support/accounts";

const MOBILE_VIEWPORT = { width: 390, height: 844 };
const DESKTOP_VIEWPORT = { width: 1280, height: 800 };
const LOAD_TIMEOUT_MS = 15_000;
const COLLECTION_HINT = "Expansions come from your collection.";
const TEST_TIMEOUT_MS = 120_000;
const OWNED = ["Asgard", "Corinthia", "Ragnar Saga"] as const;

const LABELS = {
  en: { save: "Save", saved: "Collection saved", selectAll: "Select all", clearAll: "Clear all" },
  ru: { save: "Сохранить", saved: "Коллекция сохранена", selectAll: "Выбрать все", clearAll: "Снять все" },
} as const;

type Lang = keyof typeof LABELS;

function out(name: string) {
  return test.info().outputPath(`${name}.png`);
}

async function openCollection(page: Page, lang: Lang) {
  await page.goto(`/profile?lng=${lang}#collection`);
  const section = page.locator("#collection");
  await expect(section.getByRole("checkbox").first()).toBeVisible({ timeout: LOAD_TIMEOUT_MS });
  await section.scrollIntoViewIfNeeded();
  return section;
}

async function save(page: Page, lang: Lang) {
  await page.locator("#collection").getByRole("button", { name: LABELS[lang].save, exact: true }).click();
  await expect(page.getByText(LABELS[lang].saved)).toBeVisible();
}

function originField(page: Page) {
  return page
    .locator("div")
    .filter({ has: page.getByText("Show all expansions") })
    .filter({ has: page.getByRole("combobox") })
    .last();
}

async function openOriginOptions(page: Page) {
  await originField(page).getByRole("combobox").click();
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.evaluate(() =>
    Promise.allSettled(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getTiming().iterations !== Infinity)
        .map((animation) => animation.finished),
    ),
  );
}

test.describe("collection media", () => {
  test.describe.configure({ timeout: TEST_TIMEOUT_MS });

  test.afterEach(async ({ page }) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    const section = await openCollection(page, "en");
    await section.getByRole("button", { name: LABELS.en.selectAll, exact: true }).click();
    await save(page, "en");
  });

  test("partial collection on profile and draft settings", async ({ page }) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await signInAs(page, "a");

    const section = await openCollection(page, "ru");
    await section.getByRole("button", { name: LABELS.ru.clearAll, exact: true }).click();
    for (const origin of OWNED) {
      await section.getByRole("checkbox", { name: origin, exact: true }).click();
    }
    await save(page, "ru");
    await section.screenshot({ path: out("01-collection-saved-ru-desktop") });

    await page.goto("/draft-settings?lng=en");
    await expect(page.getByText(COLLECTION_HINT)).toBeVisible({ timeout: LOAD_TIMEOUT_MS });
    await page.screenshot({ path: out("02-draft-settings-owned-en-desktop") });

    await openOriginOptions(page);
    await page.screenshot({ path: out("03-draft-origins-owned-only-en-desktop") });

    await page.keyboard.press("Escape");
    await page.getByText("Show all expansions").click();
    await openOriginOptions(page);
    await page.screenshot({ path: out("04-draft-origins-show-all-en-desktop") });
    await page.keyboard.press("Escape");

    await page.setViewportSize(MOBILE_VIEWPORT);
    await openCollection(page, "ru");
    await page.screenshot({ path: out("05-collection-ru-mobile") });
  });
});
