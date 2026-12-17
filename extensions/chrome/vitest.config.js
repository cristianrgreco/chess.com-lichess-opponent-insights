import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export const alias = { "@": path.resolve(import.meta.dirname, "src") };

export default defineConfig({
  plugins: [react()],
  resolve: { alias },
  test: {
    silent: "passed-only",
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          globals: true,
          environment: "jsdom",
          setupFiles: "./tests/setup.js",
          include: ["tests/unit/**/*.test.{js,jsx}"],
          exclude: ["tests/unit/analytics/**"],
          clearMocks: true,
          pool: "vmThreads",
        },
      },
      {
        extends: true,
        test: {
          name: "analytics",
          globals: true,
          environment: "node",
          setupFiles: "./tests/support/no-network.js",
          include: ["tests/unit/analytics/**/*.test.js"],
        },
      },
      {
        extends: true,
        test: {
          name: "live",
          globals: true,
          environment: "node",
          setupFiles: "./tests/live/setup.js",
          include: ["tests/live/**/*.test.js"],
          testTimeout: 120_000,
          fileParallelism: false,
          retry: 1,
        },
      },
    ],
  },
});
