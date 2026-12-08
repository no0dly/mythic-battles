import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./support/accounts";

const MOBILE_VIEWPORT = { width: 390, height: 844 };

function header(page: Page) {
  return page.getByRole("navigation").first();
}

test.describe("Header after sign-in", () => {
  test("shows the signed-in state without a reload", async ({ page }) => {
    await signInAs(page, "a");

    const nav = header(page);
    await expect(nav.getByRole("link", { name: process.env.E2E_USER_A_EMAIL })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Friends", exact: true })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Login", exact: true })).toHaveCount(0);
  });

  test("mobile menu shows the signed-in state without a reload", async ({ page }) => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await signInAs(page, "a");

    await page.getByRole("button", { name: "Open menu" }).click();
    const menu = page.getByRole("dialog");
    await expect(menu.getByRole("link", { name: process.env.E2E_USER_A_EMAIL })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Friends", exact: true })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Login", exact: true })).toHaveCount(0);
  });

  test("returns to the signed-out state after logout", async ({ page }) => {
    await signInAs(page, "a");
    await page.goto("/profile?lng=en");
    await page.getByRole("button", { name: "Logout", exact: true }).click();

    await expect(page).toHaveURL(/\/auth\/login/);
    await page.goto("/?lng=en");
    await expect(header(page).getByRole("link", { name: "Login", exact: true })).toBeVisible();
  });
});
