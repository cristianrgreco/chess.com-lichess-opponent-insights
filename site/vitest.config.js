import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { workerConstants } from "./src/engine/stockfish-address.js";

export const resolve = {
  alias: {
    "@": path.resolve(import.meta.dirname, "src"),
    "@insights": path.resolve(import.meta.dirname, "../insights/src"),
    "@extension": path.resolve(import.meta.dirname, "../extensions/chrome"),
  },
  dedupe: ["chess.js"],
};

export default defineConfig({
  plugins: [react()],
  resolve,
  define: workerConstants,
  server: { fs: { allow: [path.resolve(import.meta.dirname, "..")] } },
  test: {
    testTimeout: 30_000,
    globals: true,
    environment: "jsdom",
    setupFiles: "./tests/setup.js",
    include: ["tests/unit/**/*.test.{js,jsx}"],
    clearMocks: true,
    silent: "passed-only",
    pool: "vmThreads",
  },
});
