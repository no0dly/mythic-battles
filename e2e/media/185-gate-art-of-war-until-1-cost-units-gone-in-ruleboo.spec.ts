import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "../support/accounts";

const MOBILE_VIEWPORT = { width: 390, height: 844 };
const DESKTOP_VIEWPORT = { width: 1280, height: 800 };
const LOAD_TIMEOUT_MS = 15_000;
const TEST_TIMEOUT_MS = 120_000;

const COPY = {
  en: {
    checkbox: "Rulebook draft sequence",
    about: /about rulebook draft sequence/i,
    aowInTooltip: /Art of War stays locked until every 1-cost unit/i,
  },
  ru: {
    checkbox: "Последовательность драфта по правилам",
    about: /О последовательности драфта по правилам/i,
    aowInTooltip: /Искусство войны недоступно, пока в пуле остаются юниты за 1 очко/i,
  },
} as const;

type Lang = keyof typeof COPY;

function out(name: string) {
  return test.info().outputPath(`${name}.png`);
}

async function openDraftSettings(page: Page, lang: Lang) {
  await page.goto(`/draft-settings?lng=${lang}`);
  await expect(
    page.getByRole("checkbox", { name: COPY[lang].checkbox })
  ).toBeVisible({ timeout: LOAD_TIMEOUT_MS });
}

test.describe("rulebook art of war gate media", () => {
  test.describe.configure({ timeout: TEST_TIMEOUT_MS });

  test("settings tooltip mentions art of war unlock (en/ru, desktop/mobile)", async ({
    page,
  }) => {
    await signInAs(page, "a");

    await page.setViewportSize(DESKTOP_VIEWPORT);
    await openDraftSettings(page, "en");
    await page.getByRole("button", { name: COPY.en.about }).click();
    await expect(page.getByText(COPY.en.aowInTooltip)).toBeVisible({
      timeout: LOAD_TIMEOUT_MS,
    });
    await page.screenshot({ path: out("01-rulebook-aow-tooltip-en-desktop") });

    await page.setViewportSize(MOBILE_VIEWPORT);
    await openDraftSettings(page, "en");
    await page.getByRole("button", { name: COPY.en.about }).click();
    await expect(page.getByText(COPY.en.aowInTooltip)).toBeVisible({
      timeout: LOAD_TIMEOUT_MS,
    });
    await page.screenshot({ path: out("02-rulebook-aow-tooltip-en-mobile") });

    await page.setViewportSize(DESKTOP_VIEWPORT);
    await openDraftSettings(page, "ru");
    await page.getByRole("button", { name: COPY.ru.about }).click();
    await expect(page.getByText(COPY.ru.aowInTooltip)).toBeVisible({
      timeout: LOAD_TIMEOUT_MS,
    });
    await page.screenshot({ path: out("03-rulebook-aow-tooltip-ru-desktop") });

    await page.setViewportSize(MOBILE_VIEWPORT);
    await openDraftSettings(page, "ru");
    await page.getByRole("button", { name: COPY.ru.about }).click();
    await expect(page.getByText(COPY.ru.aowInTooltip)).toBeVisible({
      timeout: LOAD_TIMEOUT_MS,
    });
    await page.screenshot({ path: out("04-rulebook-aow-tooltip-ru-mobile") });
  });
});
