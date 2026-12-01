import { defineConfig } from "@playwright/test";

/**
 * E2E tests load the built extension (dist/) into Chromium and run it against local copies of the
 * Lichess and Chess.com game pages, with the backend API mocked.
 *
 * Screenshots must match the baselines exactly, so the tests run inside the Playwright Docker image
 * (`npm run test:e2e`) for identical rendering locally and in CI. Use `npm run test:e2e:native` to
 * run outside Docker without the screenshot comparisons.
 *
 * @see https://playwright.dev/docs/chrome-extensions
 */
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  expect: {
    // Strict on purpose: a single changed digit in a chart label must fail
    toHaveScreenshot: { maxDiffPixels: 0 },
  },
  use: {
    trace: "retain-on-failure",
  },
});
