import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { crx } from "@crxjs/vite-plugin";
import manifest from "./manifest.json" with { type: "json" };
import { resolve } from "./vitest.config.js";

const TRIAL = { ...manifest, name: "Aftermove trial" };

export default defineConfig(({ mode }) => ({
  plugins: [react(), crx({ manifest: mode === "trial" ? TRIAL : manifest })],
  resolve,
  build: { outDir: mode === "trial" ? "dist-trial" : "dist" },
}));
