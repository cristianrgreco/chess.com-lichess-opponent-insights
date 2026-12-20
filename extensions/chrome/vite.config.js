import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { crx } from "@crxjs/vite-plugin";
import manifest from "./manifest.json" with { type: "json" };
import { resolve } from "./vitest.config.js";

const TRIAL = {
  ...manifest,
  name: "Aftermove trial",
  permissions: [...manifest.permissions, "offscreen"],
  content_security_policy: { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'" },
};
const trialBuild = {
  outDir: "dist-trial",
  rollupOptions: { input: { offscreen: "src/offscreen/index.html" } },
};

export default defineConfig(({ mode }) => ({
  plugins: [react(), crx({ manifest: mode === "trial" ? TRIAL : manifest })],
  resolve,
  publicDir: mode === "trial" ? "../../site/public" : false,
  build: mode === "trial" ? trialBuild : { outDir: "dist" },
}));
