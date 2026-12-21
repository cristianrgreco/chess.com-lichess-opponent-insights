import { defineConfig } from "@playwright/test";

const PORT = 5181;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 240_000,
  fullyParallel: true,
  expect: { timeout: 100_000 },
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    channel: process.env.CI ? "chrome" : undefined,
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    viewport: { width: 1280, height: 800 },
    contextOptions: { reducedMotion: "reduce" },
  },
  webServer: { command: `npx vite preview --port ${PORT}`, port: PORT, reuseExistingServer: false },
});
