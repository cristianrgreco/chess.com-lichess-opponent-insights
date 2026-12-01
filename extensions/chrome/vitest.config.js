import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Also in jsconfig.json, for editors
export const alias = { "@": path.resolve(import.meta.dirname, "src") };

/*
 * Unit tests. They don't build the extension, so they don't need the Chrome extension plugin from vite.config.js.
 * The e2e tests (tests/e2e) run with Playwright: see playwright.config.js.
 */
export default defineConfig({
  plugins: [react()],
  resolve: { alias },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: "./tests/setup.js",
    include: ["tests/unit/**/*.test.{js,jsx}"],
    clearMocks: true,
    // The extension logs its progress to the page console: only show that output for failing tests
    silent: "passed-only",
    // Create each test environment once per worker rather than once per file, keeping per-file isolation
    pool: "vmThreads",
  },
});
