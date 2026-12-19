import { expect, test, type Locator, type Page } from "@playwright/test";

const MOBILE_VIEWPORT = { width: 390, height: 844 };
const DESKTOP_VIEWPORT = { width: 1280, height: 800 };
const LOAD_TIMEOUT_MS = 15_000;
const TEST_TIMEOUT_MS = 120_000;

const COPY = {
  en: {
    wiki: /wiki/i,
    maps: /^Maps$/i,
    type: "Type",
  },
  ru: {
    wiki: /вики/i,
    maps: /^Карты$/i,
    type: "Тип",
  },
} as const;

type Lang = keyof typeof COPY;

function out(name: string) {
  return test.info().outputPath(`${name}.png`);
}

async function expectImageLoaded(image: Locator) {
  await expect(image).toBeVisible({ timeout: LOAD_TIMEOUT_MS });
  await expect
    .poll(async () =>
      image.evaluate(
        (element) =>
          element instanceof HTMLImageElement &&
          element.complete &&
          element.naturalWidth > 0,
      ),
    )
    .toBe(true);
}

async function expectDialogSettled(dialog: Locator) {
  await expect(dialog).toBeVisible({ timeout: LOAD_TIMEOUT_MS });
  await expect
    .poll(async () =>
      dialog.evaluate((element) => Number(getComputedStyle(element).opacity)),
    )
    .toBe(1);
  await expectImageLoaded(dialog.locator("img").first());
}

async function selectMapsType(page: Page, lang: Lang) {
  await page.getByLabel(COPY[lang].type, { exact: true }).click();
  const popover = page.locator("[data-radix-popper-content-wrapper]").last();
  await popover
    .getByPlaceholder(/Search|Поиск/i)
    .fill(lang === "en" ? "Maps" : "Карты");
  await popover.getByRole("option", { name: COPY[lang].maps }).click();
  await page.keyboard.press("Escape");
  await expect(popover).toBeHidden({ timeout: LOAD_TIMEOUT_MS });
  const firstMap = page.getByTestId("map-item").first();
  await expect(firstMap).toBeVisible({ timeout: LOAD_TIMEOUT_MS });
  await expectImageLoaded(firstMap.locator("img"));
}

async function openWiki(page: Page, lang: Lang) {
  await page.goto(`/wiki?lng=${lang}`);
  await expect(page.getByRole("heading", { name: COPY[lang].wiki })).toBeVisible({
    timeout: LOAD_TIMEOUT_MS,
  });
  const firstCard = page.getByTestId("card-item").first();
  await expect(firstCard).toBeVisible({ timeout: LOAD_TIMEOUT_MS });
  await expect(firstCard.locator("img")).toHaveAttribute(
    "src",
    /\/thumbs\/thumb\/.+\.webp/,
  );
  await expectImageLoaded(firstCard.locator("img"));
}

test.describe("compressed card and map thumbnails media", () => {
  test.describe.configure({ timeout: TEST_TIMEOUT_MS });

  test("wiki cards, card preview, maps, and map zoom (en/ru, desktop/mobile)", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await openWiki(page, "en");
    await page.screenshot({
      path: out("01-wiki-cards-en-desktop"),
      fullPage: true,
    });

    await page.getByTestId("card-item").first().click();
    const cardDialog = page.getByRole("dialog");
    await expect(cardDialog.locator("img").first()).toHaveAttribute(
      "src",
      /\/thumbs\/preview\/.+\.webp/,
    );
    await expectDialogSettled(cardDialog);
    await page.screenshot({
      path: out("02-wiki-card-preview-en-desktop"),
      fullPage: true,
    });
    await page.getByRole("button", { name: /close/i }).first().click();
    await expect(cardDialog).not.toBeVisible({ timeout: LOAD_TIMEOUT_MS });

    await selectMapsType(page, "en");
    await expect(
      page.getByTestId("map-item").first().locator("img"),
    ).toHaveAttribute("src", /\/thumbs\/thumb\/.+\.webp/);
    await page.screenshot({
      path: out("03-wiki-maps-en-desktop"),
      fullPage: true,
    });

    await page.getByTestId("map-item").first().click();
    const mapDialog = page.getByRole("dialog");
    await expect(mapDialog.locator("img").first()).toHaveAttribute(
      "src",
      /supabase\.co\/storage\/v1\/object\/public\//,
    );
    await expectDialogSettled(mapDialog);
    await page.screenshot({
      path: out("04-wiki-map-preview-en-desktop"),
      fullPage: true,
    });
    await page.getByRole("button", { name: /close/i }).first().click();
    await expect(mapDialog).not.toBeVisible({ timeout: LOAD_TIMEOUT_MS });

    await page.setViewportSize(MOBILE_VIEWPORT);
    await openWiki(page, "en");
    await page.screenshot({
      path: out("05-wiki-cards-en-mobile"),
      fullPage: true,
    });
    await page.getByTestId("card-item").first().click();
    await expect(page.getByRole("dialog").locator("img").first()).toHaveAttribute(
      "src",
      /\/thumbs\/preview\/.+\.webp/,
    );
    await expectDialogSettled(page.getByRole("dialog"));
    await page.screenshot({
      path: out("06-wiki-card-preview-en-mobile"),
      fullPage: true,
    });
    await page.getByRole("button", { name: /close/i }).first().click();
    await selectMapsType(page, "en");
    await page.screenshot({
      path: out("07-wiki-maps-en-mobile"),
      fullPage: true,
    });
    await page.getByTestId("map-item").first().click();
    await expectDialogSettled(page.getByRole("dialog"));
    await page.screenshot({
      path: out("08-wiki-map-preview-en-mobile"),
      fullPage: true,
    });
    await page.getByRole("button", { name: /close/i }).first().click();

    await page.setViewportSize(DESKTOP_VIEWPORT);
    await openWiki(page, "ru");
    await page.screenshot({
      path: out("09-wiki-cards-ru-desktop"),
      fullPage: true,
    });
    await page.getByTestId("card-item").first().click();
    await expectDialogSettled(page.getByRole("dialog"));
    await page.screenshot({
      path: out("10-wiki-card-preview-ru-desktop"),
      fullPage: true,
    });
    await page.getByRole("button", { name: /close/i }).first().click();
    await selectMapsType(page, "ru");
    await page.screenshot({
      path: out("11-wiki-maps-ru-desktop"),
      fullPage: true,
    });
    await page.getByTestId("map-item").first().click();
    await expectDialogSettled(page.getByRole("dialog"));
    await page.screenshot({
      path: out("12-wiki-map-preview-ru-desktop"),
      fullPage: true,
    });
    await page.getByRole("button", { name: /close/i }).first().click();

    await page.setViewportSize(MOBILE_VIEWPORT);
    await openWiki(page, "ru");
    await page.screenshot({
      path: out("13-wiki-cards-ru-mobile"),
      fullPage: true,
    });
    await page.getByTestId("card-item").first().click();
    await expectDialogSettled(page.getByRole("dialog"));
    await page.screenshot({
      path: out("14-wiki-card-preview-ru-mobile"),
      fullPage: true,
    });
    await page.getByRole("button", { name: /close/i }).first().click();
    await selectMapsType(page, "ru");
    await page.screenshot({
      path: out("15-wiki-maps-ru-mobile"),
      fullPage: true,
    });
    await page.getByTestId("map-item").first().click();
    await expectDialogSettled(page.getByRole("dialog"));
    await page.screenshot({
      path: out("16-wiki-map-preview-ru-mobile"),
      fullPage: true,
    });
  });
});
