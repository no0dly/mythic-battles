import { expect, test, type Page } from "@playwright/test";
import { accountEmail, signInAs } from "../support/accounts";

const MOBILE_VIEWPORT = { width: 390, height: 844 };
const DESKTOP_VIEWPORT = { width: 1280, height: 800 };

const LABELS = {
  en: { friends: "Friends", notifications: "Notifications", login: "Login" },
  ru: { friends: "Друзья", notifications: "Уведомления", login: "Войти" },
} as const;

type Lang = keyof typeof LABELS;

function header(page: Page) {
  return page.getByRole("navigation").first();
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

async function expectSignedInHeader(page: Page, lang: Lang) {
  const nav = header(page);
  await expect(nav.getByRole("button", { name: LABELS[lang].notifications })).toBeVisible();
  await expect(nav.getByRole("link", { name: LABELS[lang].login, exact: true })).toHaveCount(0);
}

test("header updates after sign-in and sign-out", async ({ page }) => {
  await page.setViewportSize(DESKTOP_VIEWPORT);
  await page.goto("/?lng=en");
  await expect(header(page).getByRole("link", { name: LABELS.en.login, exact: true })).toBeVisible();
  await shot(page, "01-header-signed-out-en-desktop");

  await signInAs(page, "a");
  await expect(header(page).getByRole("link", { name: accountEmail("a"), exact: true })).toBeVisible();
  await expect(header(page).getByRole("link", { name: LABELS.en.friends, exact: true })).toBeVisible();
  await expectSignedInHeader(page, "en");
  await shot(page, "02-header-signed-in-en-desktop");

  await page.goto("/?lng=ru");
  await expect(header(page).getByRole("link", { name: LABELS.ru.friends, exact: true })).toBeVisible();
  await expectSignedInHeader(page, "ru");
  await shot(page, "03-header-signed-in-ru-desktop");

  for (const [index, lang] of (["en", "ru"] as const).entries()) {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await page.goto(`/?lng=${lang}`);
    await expectSignedInHeader(page, lang);
    await page.getByRole("button", { name: "Open menu" }).click();
    const menu = page.getByRole("dialog");
    await expect(menu.getByRole("link", { name: accountEmail("a"), exact: true })).toBeVisible();
    await expect(menu.getByRole("link", { name: LABELS[lang].friends, exact: true })).toBeVisible();
    await page.evaluate(() =>
      Promise.allSettled(
        document
          .getAnimations()
          .filter((animation) => animation.effect?.getTiming().iterations !== Infinity)
          .map((animation) => animation.finished),
      ),
    );
    await shot(page, `0${4 + index}-mobile-menu-signed-in-${lang}-mobile`);
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
  }

  await page.setViewportSize(DESKTOP_VIEWPORT);
  await page.goto("/profile?lng=en");
  await page.getByRole("button", { name: "Logout", exact: true }).click();
  await expect(page).toHaveURL(/\/auth\/login/);
  await expect(header(page).getByRole("link", { name: LABELS.en.login, exact: true })).toBeVisible();
  await expect(header(page).getByRole("button", { name: LABELS.en.notifications })).toHaveCount(0);
  await shot(page, "06-header-after-logout-en-desktop");
});
