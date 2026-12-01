import path from "node:path";
import { defineConfig } from "vitest/config";

const resolve = { alias: { "@": path.resolve(import.meta.dirname, "src") } };

/*
 * - unit: pure logic and handlers with the network mocked (nock). No network, no Docker.
 * - integration: handlers against a real DynamoDB (DynamoDB Local via Testcontainers). Needs Docker.
 * - live: the real Chess.com and Lichess APIs (and the deployed API if API_URL is set). Needs network.
 */
export default defineConfig({
  test: {
    // Handlers log each request: only show console output for failing tests
    silent: "passed-only",
    projects: [
      {
        resolve,
        test: {
          name: "unit",
          globals: true,
          include: ["tests/unit/**/*.test.js"],
          setupFiles: ["tests/setup/no-network.js"],
        },
      },
      {
        resolve,
        test: {
          name: "integration",
          globals: true,
          include: ["tests/integration/**/*.test.js"],
          globalSetup: ["tests/integration/global-setup.js"],
          setupFiles: ["tests/integration/setup.js", "tests/setup/no-network.js"],
          testTimeout: 30_000,
          hookTimeout: 120_000,
        },
      },
      {
        resolve,
        test: {
          name: "live",
          globals: true,
          include: ["tests/live/**/*.test.js"],
          testTimeout: 120_000,
          hookTimeout: 120_000,
          // Real services are rate limited, so run files one at a time and retry transient failures
          fileParallelism: false,
          retry: 1,
        },
      },
    ],
  },
});
