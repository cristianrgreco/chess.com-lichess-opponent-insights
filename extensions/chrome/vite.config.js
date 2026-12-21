import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { crx } from "@crxjs/vite-plugin";
import manifest from "./manifest.json" with { type: "json" };
import { resolve } from "./vitest.config.js";

export default defineConfig({
  plugins: [react(), crx({ manifest })],
  resolve,
  build: { rollupOptions: { input: { offscreen: "src/offscreen/index.html" } } },
});
