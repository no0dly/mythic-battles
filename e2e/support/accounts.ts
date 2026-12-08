import { expect, test, type Page } from "@playwright/test";

export type E2EAccount = "a" | "b";

const ACCOUNT_ENV = {
  a: { email: "E2E_USER_A_EMAIL", password: "E2E_USER_A_PASSWORD" },
  b: { email: "E2E_USER_B_EMAIL", password: "E2E_USER_B_PASSWORD" },
} as const;

const LOGIN_PATH = "/auth/login?lng=en";
const SIGN_IN_TIMEOUT_MS = 15_000;

function credentials(account: E2EAccount) {
  const names = ACCOUNT_ENV[account];
  return {
    email: process.env[names.email],
    password: process.env[names.password],
    names,
  };
}

export function accountEmail(account: E2EAccount) {
  return credentials(account).email;
}

/**
 * Signs in as one of the dedicated e2e accounts. Skips the test when that account isn't configured,
 * so a missing .env.test never makes a test fall back to some other session.
 */
export async function signInAs(page: Page, account: E2EAccount) {
  const { email, password, names } = credentials(account);
  test.skip(
    !email || !password,
    `Set ${names.email} and ${names.password} in .env.test to run signed-in tests.`,
  );

  await page.goto(LOGIN_PATH);
  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Login", exact: true }).click();
  await expect(page).toHaveURL(/\/(\?.*)?$/, { timeout: SIGN_IN_TIMEOUT_MS });
}
