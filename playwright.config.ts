import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

const E2E_ENV_FILE = '.env.test';
const E2E_PORT = 3100;
const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;
const PRODUCTION_SUPABASE_URL = 'https://xlzywbaaazcbkghoywse.supabase.co';

if (existsSync(E2E_ENV_FILE)) {
  process.loadEnvFile(E2E_ENV_FILE);
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    `E2E tests need NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in ${E2E_ENV_FILE} or the environment.`,
  );
}

// Tests write only as the e2e accounts, through row-level security. An admin key would bypass that.
const privilegedKeys = Object.keys(process.env).filter((name) =>
  /SERVICE_ROLE|SECRET_KEY|DB_PASSWORD|DATABASE_URL/i.test(name),
);
if (privilegedKeys.length > 0) {
  throw new Error(
    `E2E tests refuse to run with privileged database credentials in the environment: ${privilegedKeys.join(', ')}.`,
  );
}

const isProduction =
  supabaseUrl.replace(/\/+$/, '') === PRODUCTION_SUPABASE_URL;
if (isProduction && process.env.E2E_ALLOW_PRODUCTION !== 'true') {
  throw new Error(
    'E2E tests are pointed at the production Supabase project. Set E2E_ALLOW_PRODUCTION=true to confirm, and follow "E2E tests" in AGENTS.md.',
  );
}

const MEDIA_TESTS = '**/media/**';
// Set only by `node scripts/factory.mjs media`, so CI and the normal e2e run never execute capture scripts.
const mediaDir = process.env.MEDIA_DIR;

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: './e2e',
  /* The e2e accounts are shared, so against production tests run one at a time to avoid racing each other. */
  fullyParallel: !isProduction,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI || isProduction ? 1 : undefined,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: 'html',
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('')`. */
    baseURL: E2E_BASE_URL,

    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'on-first-retry',
  },

  /* Configure projects for major browsers */
  projects: [
    {
      name: 'chromium',
      testIgnore: MEDIA_TESTS,
      use: { ...devices['Desktop Chrome'] },
    },

    {
      name: 'firefox',
      testIgnore: MEDIA_TESTS,
      use: { ...devices['Desktop Firefox'] },
    },

    {
      name: 'webkit',
      testIgnore: MEDIA_TESTS,
      use: { ...devices['Desktop Safari'] },
    },

    ...(mediaDir
      ? [
          {
            name: 'media',
            testMatch: MEDIA_TESTS,
            outputDir: mediaDir,
            use: { ...devices['Desktop Chrome'], video: 'on' as const },
          },
        ]
      : []),

    /* Test against mobile viewports. */
    // {
    //   name: 'Mobile Chrome',
    //   use: { ...devices['Pixel 5'] },
    // },
    // {
    //   name: 'Mobile Safari',
    //   use: { ...devices['iPhone 12'] },
    // },

    /* Test against branded browsers. */
    // {
    //   name: 'Microsoft Edge',
    //   use: { ...devices['Desktop Edge'], channel: 'msedge' },
    // },
    // {
    //   name: 'Google Chrome',
    //   use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    // },
  ],

  /* Its own port and never reused, so a dev server already running against production can't serve the tests. */
  webServer: {
    command: `pnpm dev --port ${E2E_PORT}`,
    url: E2E_BASE_URL,
    reuseExistingServer: false,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: supabaseKey,
    },
  },
});
