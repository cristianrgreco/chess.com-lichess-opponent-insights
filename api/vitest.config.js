import path from "node:path";
import { defineConfig } from "vitest/config";

const resolve = { alias: { "@": path.resolve(import.meta.dirname, "src") } };

export default defineConfig({
  test: {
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
          name: "live",
          globals: true,
          include: ["tests/live/**/*.test.js"],
          testTimeout: 120_000,
          hookTimeout: 120_000,
          fileParallelism: false,
          retry: { count: 1, delay: 60_000 },
        },
      },
    ],
  },
});
