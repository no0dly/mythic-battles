import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./support/accounts";

const OWNED = "Asgard";
const LOAD_TIMEOUT_MS = 15_000;
const TEST_TIMEOUT_MS = 90_000;

async function openCollection(page: Page) {
  await page.goto("/profile?lng=en#collection");
  const section = page.locator("#collection");
  await expect(section.getByRole("checkbox").first()).toBeVisible({ timeout: LOAD_TIMEOUT_MS });
  return section;
}

async function saveCollection(page: Page) {
  await page.locator("#collection").getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Collection saved")).toBeVisible();
}

async function resetCollection(page: Page) {
  const section = await openCollection(page);
  const allowAll = section.getByRole("button", { name: "Allow all", exact: true });
  const count = await allowAll.count();
  for (let index = 0; index < count; index++) {
    await allowAll.nth(index).click();
  }
  await section.getByRole("button", { name: "Select all", exact: true }).click();
  await saveCollection(page);
}

test.describe("Ban list", () => {
  test.describe.configure({ timeout: TEST_TIMEOUT_MS });

  test.beforeEach(async ({ page }) => {
    await signInAs(page, "a");
  });

  test.afterEach(async ({ page }) => {
    await resetCollection(page);
  });

  test("saves bans on the profile and applies them in draft setup", async ({ page }) => {
    const section = await openCollection(page);
    await section.getByRole("button", { name: "Clear all", exact: true }).click();
    await section.getByRole("checkbox", { name: OWNED, exact: true }).click();

    await expect(section.getByRole("heading", { name: "Ban list" })).toBeVisible();
    await expect(section.getByRole("button", { name: "Ban all", exact: true })).toBeVisible({
      timeout: LOAD_TIMEOUT_MS,
    });
    await section.getByRole("button", { name: "Ban all", exact: true }).click();
    await expect(section.getByText(/Banned: \d+/).first()).toBeVisible();
    await saveCollection(page);

    const reloaded = await openCollection(page);
    await expect(reloaded.getByRole("checkbox", { name: OWNED, exact: true })).toBeChecked();
    await expect(reloaded.getByText(/Banned: \d+/).first()).toBeVisible();

    await page.goto("/draft-settings?lng=en");
    await expect(page.getByText("Ban list", { exact: true }).first()).toBeVisible({
      timeout: LOAD_TIMEOUT_MS,
    });
    await page
      .getByRole("button", { name: /Ban list, .*banned\. Expand or collapse/i })
      .click();
    await expect(page.getByRole("tab", { name: "My ban list" })).toHaveAttribute(
      "data-state",
      "active"
    );
    await expect(page.getByRole("list", { name: "Ban list" }).locator("li").first()).toBeVisible();

    await page.getByRole("tab", { name: "No bans" }).click();
    await expect(page.getByText("No banned units.")).toBeVisible();

    await page.getByRole("tab", { name: "My ban list" }).click();
    await expect(page.getByRole("list", { name: "Ban list" }).locator("li").first()).toBeVisible();
  });
});
