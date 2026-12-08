import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "../support/accounts";

const MOBILE_VIEWPORT = { width: 390, height: 844 };
const DESKTOP_VIEWPORT = { width: 1280, height: 800 };
const LOAD_TIMEOUT_MS = 15_000;
const TEST_TIMEOUT_MS = 120_000;
const OWNED = "Asgard";

const LABELS = {
  en: {
    save: "Save",
    saved: "Collection saved",
    selectAll: "Select all",
    clearAll: "Clear all",
    banList: "Ban list",
    banAll: "Ban all",
    allowAll: "Allow all",
    myBanList: "My ban list",
    noBans: "No bans",
    empty: "No banned units.",
  },
  ru: {
    save: "Сохранить",
    saved: "Коллекция сохранена",
    selectAll: "Выбрать все",
    clearAll: "Снять все",
    banList: "Бан-лист",
    banAll: "Забанить все",
    allowAll: "Разрешить все",
    myBanList: "Мой бан-лист",
    noBans: "Без банов",
    empty: "Забаненных юнитов нет.",
  },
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

async function resetCollection(page: Page) {
  await page.setViewportSize(DESKTOP_VIEWPORT);
  const section = await openCollection(page, "en");
  const allowAll = section.getByRole("button", { name: LABELS.en.allowAll, exact: true });
  const count = await allowAll.count();
  for (let index = 0; index < count; index++) {
    await allowAll.nth(index).click();
  }
  await section.getByRole("button", { name: LABELS.en.selectAll, exact: true }).click();
  await save(page, "en");
}

test.describe("ban list media", () => {
  test.describe.configure({ timeout: TEST_TIMEOUT_MS });

  test.afterEach(async ({ page }) => {
    await resetCollection(page);
  });

  test("profile bans and draft setup modes", async ({ page }) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await signInAs(page, "a");

    const sectionRu = await openCollection(page, "ru");
    await sectionRu.getByRole("button", { name: LABELS.ru.clearAll, exact: true }).click();
    await sectionRu.getByRole("checkbox", { name: OWNED, exact: true }).click();
    await expect(sectionRu.getByRole("heading", { name: LABELS.ru.banList })).toBeVisible();
    await expect(sectionRu.getByRole("button", { name: LABELS.ru.banAll, exact: true })).toBeVisible({
      timeout: LOAD_TIMEOUT_MS,
    });
    await sectionRu.getByRole("button", { name: LABELS.ru.banAll, exact: true }).click();
    await expect(sectionRu.getByText(/Забанено: \d+/).first()).toBeVisible();
    await save(page, "ru");
    await sectionRu.screenshot({ path: out("01-profile-ban-list-ru-desktop") });

    await page.setViewportSize(MOBILE_VIEWPORT);
    await openCollection(page, "ru");
    await page.screenshot({ path: out("02-profile-ban-list-ru-mobile") });

    await page.setViewportSize(DESKTOP_VIEWPORT);
    const sectionEn = await openCollection(page, "en");
    await expect(sectionEn.getByText(/Banned: \d+/).first()).toBeVisible();
    await sectionEn.getByRole("heading", { name: LABELS.en.banList }).scrollIntoViewIfNeeded();
    await sectionEn.screenshot({ path: out("03-profile-ban-list-en-desktop") });

    await page.goto("/draft-settings?lng=en");
    const banListEn = page.getByText(LABELS.en.banList, { exact: true }).first();
    await expect(page.getByRole("tab", { name: LABELS.en.myBanList })).toHaveAttribute(
      "data-state",
      "active",
      { timeout: LOAD_TIMEOUT_MS }
    );
    await expect(page.getByRole("list", { name: LABELS.en.banList }).locator("li").first()).toBeVisible();
    await banListEn.scrollIntoViewIfNeeded();
    await page.screenshot({ path: out("04-draft-ban-list-mine-en-desktop") });

    await page.getByRole("tab", { name: LABELS.en.noBans }).click();
    await expect(page.getByRole("tab", { name: LABELS.en.noBans })).toHaveAttribute("data-state", "active");
    await expect(page.getByText(LABELS.en.empty)).toBeVisible();
    await banListEn.scrollIntoViewIfNeeded();
    await page.screenshot({ path: out("05-draft-ban-list-none-en-desktop") });

    await page.setViewportSize(MOBILE_VIEWPORT);
    await page.goto("/draft-settings?lng=ru");
    const banListRu = page.getByText(LABELS.ru.banList, { exact: true }).first();
    await expect(page.getByRole("tab", { name: LABELS.ru.myBanList })).toHaveAttribute(
      "data-state",
      "active",
      { timeout: LOAD_TIMEOUT_MS }
    );
    await expect(page.getByRole("list", { name: LABELS.ru.banList }).locator("li").first()).toBeVisible();
    await banListRu.scrollIntoViewIfNeeded();
    await page.screenshot({ path: out("06-draft-ban-list-mine-ru-mobile") });
  });
});
