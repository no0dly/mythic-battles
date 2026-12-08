import { expect, test, type Locator, type Page } from "@playwright/test";
import { accountEmail, signInAs } from "./support/accounts";

const MOBILE_VIEWPORT = { width: 390, height: 844 };

function header(page: Page) {
  return page.getByRole("navigation").first();
}

async function expectSignedInLinks(scope: Locator) {
  await expect(scope.getByRole("link", { name: accountEmail("a"), exact: true })).toBeVisible();
  await expect(scope.getByRole("link", { name: "Friends", exact: true })).toBeVisible();
  await expect(scope.getByRole("link", { name: "Login", exact: true })).toHaveCount(0);
}

test.describe("Header after sign-in", () => {
  test("shows the signed-in state without a reload", async ({ page }) => {
    await signInAs(page, "a");

    const nav = header(page);
    await expectSignedInLinks(nav);
    await expect(nav.getByRole("button", { name: "Notifications", exact: true })).toBeVisible();
  });

  test("mobile menu shows the signed-in state without a reload", async ({ page }) => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await signInAs(page, "a");

    await expect(
      header(page).getByRole("button", { name: "Notifications", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Open menu" }).click();
    await expectSignedInLinks(page.getByRole("dialog"));
  });

  test("returns to the signed-out state after logout without a reload", async ({ page }) => {
    await signInAs(page, "a");
    await page.goto("/profile?lng=en");
    await page.getByRole("button", { name: "Logout", exact: true }).click();

    await expect(page).toHaveURL(/\/auth\/login/);
    const nav = header(page);
    await expect(nav.getByRole("link", { name: "Login", exact: true })).toBeVisible();
    await expect(nav.getByRole("button", { name: "Notifications", exact: true })).toHaveCount(0);
  });
});
