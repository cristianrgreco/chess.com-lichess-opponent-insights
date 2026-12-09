import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  expect: {
    toHaveScreenshot: { maxDiffPixels: 0 },
  },
  use: {
    trace: "retain-on-failure",
    viewport: { width: 1280, height: 1000 },
    deviceScaleFactor: 1,
    locale: "en-GB",
    timezoneId: "UTC",
  },
});
