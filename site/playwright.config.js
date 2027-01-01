import { createHash } from "node:crypto";
import { defineConfig } from "@playwright/test";

const portOf = (folder) => 20_000 + (createHash("sha1").update(folder).digest().readUInt16BE() % 20_000);
const PORT = portOf(import.meta.dirname);
const REAL_ENGINE = "**/engine.spec.js";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    channel: process.env.CI ? "chrome" : undefined,
    launchOptions: { executablePath: process.env.OLDER_CHROMIUM },
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    viewport: { width: 1280, height: 800 },
    contextOptions: { reducedMotion: "reduce" },
  },
  projects: [
    { name: "recorded engine", testIgnore: REAL_ENGINE, timeout: 90_000, expect: { timeout: 45_000 } },
    {
      name: "real engine",
      testMatch: REAL_ENGINE,
      timeout: 120_000,
      expect: { timeout: 60_000 },
      use: { hasRealEngine: true },
    },
  ],
  webServer: { command: `npx vite preview --port ${PORT} --strictPort`, port: PORT, reuseExistingServer: false },
});
