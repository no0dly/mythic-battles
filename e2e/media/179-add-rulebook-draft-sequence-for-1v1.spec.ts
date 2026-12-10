import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "../support/accounts";

const MOBILE_VIEWPORT = { width: 390, height: 844 };
const DESKTOP_VIEWPORT = { width: 1280, height: 800 };
const LOAD_TIMEOUT_MS = 15_000;
const TEST_TIMEOUT_MS = 120_000;

const COPY = {
  en: {
    checkbox: "Rulebook draft sequence",
    mode1v1: "1v1",
    modeFfa: "1v1v1",
  },
  ru: {
    checkbox: "Последовательность драфта по правилам",
    mode1v1: "1v1",
    modeFfa: "1v1v1",
  },
} as const;

type Lang = keyof typeof COPY;

function out(name: string) {
  return test.info().outputPath(`${name}.png`);
}

async function openDraftSettings(page: Page, lang: Lang) {
  await page.goto(`/draft-settings?lng=${lang}`);
  await expect(
    page.getByRole("radio", { name: new RegExp(COPY[lang].mode1v1, "i") }).first()
  ).toBeVisible({ timeout: LOAD_TIMEOUT_MS });
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: out(name), fullPage: true });
}

test.describe("rulebook draft sequence media", () => {
  test.describe.configure({ timeout: TEST_TIMEOUT_MS });

  test("draft settings checkbox by mode and language", async ({ page }) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await signInAs(page, "a");

    await openDraftSettings(page, "en");
    const enCheckbox = page.getByRole("checkbox", { name: COPY.en.checkbox });
    await expect(enCheckbox).toBeVisible();
    await enCheckbox.scrollIntoViewIfNeeded();
    await shot(page, "01-draft-settings-rulebook-en-desktop");

    await page.setViewportSize(MOBILE_VIEWPORT);
    await openDraftSettings(page, "en");
    await expect(page.getByRole("checkbox", { name: COPY.en.checkbox })).toBeVisible();
    await page.getByRole("checkbox", { name: COPY.en.checkbox }).scrollIntoViewIfNeeded();
    await shot(page, "02-draft-settings-rulebook-en-mobile");

    await page.setViewportSize(DESKTOP_VIEWPORT);
    await openDraftSettings(page, "ru");
    const ruCheckbox = page.getByRole("checkbox", { name: COPY.ru.checkbox });
    await expect(ruCheckbox).toBeVisible();
    await ruCheckbox.scrollIntoViewIfNeeded();
    await shot(page, "03-draft-settings-rulebook-ru-desktop");

    await page.setViewportSize(MOBILE_VIEWPORT);
    await openDraftSettings(page, "ru");
    await expect(page.getByRole("checkbox", { name: COPY.ru.checkbox })).toBeVisible();
    await page.getByRole("checkbox", { name: COPY.ru.checkbox }).scrollIntoViewIfNeeded();
    await shot(page, "04-draft-settings-rulebook-ru-mobile");

    await page.setViewportSize(DESKTOP_VIEWPORT);
    await openDraftSettings(page, "en");
    await page.getByRole("radio", { name: new RegExp(COPY.en.modeFfa, "i") }).click();
    await expect(page.getByRole("checkbox", { name: COPY.en.checkbox })).toHaveCount(0);
    await shot(page, "05-draft-settings-ffa-hides-rulebook-en-desktop");
  });
});
