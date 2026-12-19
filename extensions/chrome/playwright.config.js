import { defineConfig } from "@playwright/test";

const STORE_SCREENSHOTS = "store-screenshots.spec.js";
const README_IMAGES = "readme-images.spec.js";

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
  projects: [
    { testIgnore: [STORE_SCREENSHOTS, README_IMAGES] },
    {
      testMatch: STORE_SCREENSHOTS,
      snapshotPathTemplate: "store/{arg}{ext}",
      use: { viewport: { width: 1280, height: 800 } },
    },
    {
      testMatch: README_IMAGES,
      snapshotPathTemplate: "readme/{arg}{ext}",
      use: { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 },
    },
  ],
  use: {
    trace: "retain-on-failure",
    viewport: { width: 1280, height: 1000 },
    deviceScaleFactor: 1,
    locale: "en-GB",
    timezoneId: "UTC",
  },
});
