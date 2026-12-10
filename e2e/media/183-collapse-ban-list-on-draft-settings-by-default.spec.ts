import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "../support/accounts";

const MOBILE_VIEWPORT = { width: 390, height: 844 };
const DESKTOP_VIEWPORT = { width: 1280, height: 800 };
const LOAD_TIMEOUT_MS = 15_000;
const TEST_TIMEOUT_MS = 120_000;

const COPY = {
  en: {
    title: "Ban list",
    modeMine: "My ban list",
    expand: /Ban list, .*banned\. Expand or collapse/i,
  },
  ru: {
    title: "Бан-лист",
    modeMine: "Мой бан-лист",
    expand: /Бан-лист, .*забанено.*Развернуть или свернуть/i,
  },
} as const;

type Lang = keyof typeof COPY;

function out(name: string) {
  return test.info().outputPath(`${name}.png`);
}

async function openDraftSettings(page: Page, lang: Lang) {
  await page.goto(`/draft-settings?lng=${lang}`);
  await expect(
    page.getByRole("heading", {
      name: lang === "en" ? /draft settings/i : /настройки драфта/i,
    })
  ).toBeVisible({ timeout: LOAD_TIMEOUT_MS });
  await expect(page.getByTestId("ban-list-section")).toBeVisible({
    timeout: LOAD_TIMEOUT_MS,
  });
  // Wait until the collapsed summary shows mode + count (not the loading placeholder).
  await expect(
    page.getByText(lang === "en" ? /Banned: \d+/ : /Забанено: \d+/)
  ).toBeVisible({ timeout: LOAD_TIMEOUT_MS });
}

test.describe("collapse ban list on draft settings", () => {
  test.describe.configure({ timeout: TEST_TIMEOUT_MS });

  test("collapsed by default; expand shows modes (en/ru, desktop/mobile)", async ({
    page,
  }) => {
    await signInAs(page, "a");

    await page.setViewportSize(DESKTOP_VIEWPORT);
    await openDraftSettings(page, "en");
    await expect(page.getByRole("tab", { name: COPY.en.modeMine })).toHaveCount(0);
    await expect(page.getByText(COPY.en.title).first()).toBeVisible();
    await page.getByTestId("ban-list-section").scrollIntoViewIfNeeded();
    await page.screenshot({ path: out("01-ban-list-collapsed-en-desktop"), fullPage: true });

    await page.getByRole("button", { name: COPY.en.expand }).click();
    await expect(page.getByRole("tab", { name: COPY.en.modeMine })).toBeVisible();
    await page.screenshot({ path: out("02-ban-list-expanded-en-desktop"), fullPage: true });

    await page.setViewportSize(MOBILE_VIEWPORT);
    await openDraftSettings(page, "en");
    await expect(page.getByRole("tab", { name: COPY.en.modeMine })).toHaveCount(0);
    await page.getByTestId("ban-list-section").scrollIntoViewIfNeeded();
    await page.screenshot({ path: out("03-ban-list-collapsed-en-mobile"), fullPage: true });
    await page.getByRole("button", { name: COPY.en.expand }).click();
    await expect(page.getByRole("tab", { name: COPY.en.modeMine })).toBeVisible();
    await page.screenshot({ path: out("04-ban-list-expanded-en-mobile"), fullPage: true });

    await page.setViewportSize(DESKTOP_VIEWPORT);
    await openDraftSettings(page, "ru");
    await expect(page.getByRole("tab", { name: COPY.ru.modeMine })).toHaveCount(0);
    await page.getByTestId("ban-list-section").scrollIntoViewIfNeeded();
    await page.screenshot({ path: out("05-ban-list-collapsed-ru-desktop"), fullPage: true });
    await page.getByRole("button", { name: COPY.ru.expand }).click();
    await expect(page.getByRole("tab", { name: COPY.ru.modeMine })).toBeVisible();
    await page.screenshot({ path: out("06-ban-list-expanded-ru-desktop"), fullPage: true });

    await page.setViewportSize(MOBILE_VIEWPORT);
    await openDraftSettings(page, "ru");
    await expect(page.getByRole("tab", { name: COPY.ru.modeMine })).toHaveCount(0);
    await page.getByTestId("ban-list-section").scrollIntoViewIfNeeded();
    await page.screenshot({ path: out("07-ban-list-collapsed-ru-mobile"), fullPage: true });
    await page.getByRole("button", { name: COPY.ru.expand }).click();
    await expect(page.getByRole("tab", { name: COPY.ru.modeMine })).toBeVisible();
    await page.screenshot({ path: out("08-ban-list-expanded-ru-mobile"), fullPage: true });
  });
});
