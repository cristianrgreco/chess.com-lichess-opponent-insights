import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const folder = (...segments) => path.resolve(import.meta.dirname, ...segments);

export const resolve = {
  alias: {
    "@": folder("src"),
    "@insights": folder("../../insights/src"),
    "@pieces": folder("../../site/public/pieces"),
    "@site": folder("../../site/src"),
  },
  dedupe: ["chess.js"],
};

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
