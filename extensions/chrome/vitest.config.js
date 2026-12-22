import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { resolve } from "./vite.config.js";

export default defineConfig({
  plugins: [react()],
  resolve,
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: "./tests/setup.js",
    include: ["tests/unit/**/*.test.{js,jsx}"],
    clearMocks: true,
    silent: "passed-only",
    pool: "vmThreads",
  },
});
