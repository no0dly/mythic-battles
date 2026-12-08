import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./support/accounts";

const OWNED = ["Asgard", "Corinthia"] as const;
const NOT_OWNED = "Poseidon";
const LOAD_TIMEOUT_MS = 15_000;
const COLLECTION_HINT = "Expansions come from your collection.";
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

function originField(page: Page) {
  return page
    .locator("div")
    .filter({ has: page.getByText("Show all expansions") })
    .filter({ has: page.getByRole("combobox") })
    .last();
}

async function openOriginOptions(page: Page) {
  await originField(page).getByRole("combobox").click();
  const list = page.getByRole("listbox");
  await expect(list).toBeVisible();
  return list;
}

test.describe("Collection", () => {
  test.describe.configure({ timeout: TEST_TIMEOUT_MS });

  test.beforeEach(async ({ page }) => {
    await signInAs(page, "a");
  });

  test.afterEach(async ({ page }) => {
    const section = await openCollection(page);
    await section.getByRole("button", { name: "Select all", exact: true }).click();
    await saveCollection(page);
  });

  test("saved collection limits draft origins until all are shown", async ({ page }) => {
    const section = await openCollection(page);
    await section.getByRole("button", { name: "Clear all", exact: true }).click();
    for (const origin of OWNED) {
      await section.getByRole("checkbox", { name: origin, exact: true }).click();
    }
    await saveCollection(page);

    const reloaded = await openCollection(page);
    for (const origin of OWNED) {
      await expect(reloaded.getByRole("checkbox", { name: origin, exact: true })).toBeChecked();
    }
    await expect(reloaded.getByRole("checkbox", { name: NOT_OWNED, exact: true })).not.toBeChecked();

    await page.goto("/draft-settings?lng=en");
    await expect(page.getByText(COLLECTION_HINT)).toBeVisible({ timeout: LOAD_TIMEOUT_MS });
    const options = await openOriginOptions(page);
    for (const origin of OWNED) {
      await expect(options.getByRole("option", { name: origin, exact: true })).toBeVisible();
    }
    await expect(options.getByRole("option", { name: NOT_OWNED, exact: true })).toHaveCount(0);

    await page.keyboard.press("Escape");
    await page.getByText("Show all expansions").click();
    const allOptions = await openOriginOptions(page);
    await expect(allOptions.getByRole("option", { name: NOT_OWNED, exact: true })).toBeVisible();
  });
});
