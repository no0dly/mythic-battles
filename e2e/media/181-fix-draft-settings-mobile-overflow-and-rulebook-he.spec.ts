import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "../support/accounts";

const MOBILE_VIEWPORT = { width: 390, height: 844 };
const LOAD_TIMEOUT_MS = 15_000;
const TEST_TIMEOUT_MS = 120_000;

function out(name: string) {
  return test.info().outputPath(`${name}.png`);
}

async function openDraftSettings(page: Page) {
  await page.goto("/draft-settings?lng=en");
  await expect(
    page.getByRole("heading", { name: /draft settings/i })
  ).toBeVisible({ timeout: LOAD_TIMEOUT_MS });
}

test.describe("draft settings mobile overflow and rulebook help", () => {
  test.describe.configure({ timeout: TEST_TIMEOUT_MS });

  test("no horizontal overflow; rulebook help opens on tap", async ({ page }) => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await signInAs(page, "a");
    await openDraftSettings(page);

    const rulebook = page.getByRole("checkbox", {
      name: /rulebook draft sequence/i,
    });
    await expect(rulebook).toBeVisible({ timeout: LOAD_TIMEOUT_MS });
    await rulebook.scrollIntoViewIfNeeded();

    const overflow = await page.evaluate(() => {
      const doc = document.documentElement;
      return {
        scrollWidth: doc.scrollWidth,
        clientWidth: doc.clientWidth,
        bodyScrollWidth: document.body.scrollWidth,
      };
    });
    expect(
      overflow.scrollWidth,
      `horizontal overflow: scrollWidth=${overflow.scrollWidth} clientWidth=${overflow.clientWidth}`
    ).toBeLessThanOrEqual(overflow.clientWidth + 1);

    await page.screenshot({ path: out("01-draft-settings-mobile-no-overflow"), fullPage: true });

    await page
      .getByRole("button", { name: /about rulebook draft sequence/i })
      .click();
    await expect(
      page.getByText(/lead picks a divinity first/i)
    ).toBeVisible({ timeout: LOAD_TIMEOUT_MS });
    await page.screenshot({ path: out("02-draft-settings-rulebook-help-open") });
  });
});
