import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { crx } from "@crxjs/vite-plugin";
import manifest from "./manifest.json" with { type: "json" };

const folder = (...segments) => path.resolve(import.meta.dirname, ...segments);

export const resolve = {
  alias: {
    "@": folder("src"),
    "@insights": folder("../../insights/src"),
    "@pieces": folder("../../site/public/pieces"),
    "@site": folder("../../site/src"),
  },
  dedupe: ["chess.js", "react"],
};

export default defineConfig({
  plugins: [react(), crx({ manifest })],
  resolve,
  build: { rollupOptions: { input: { offscreen: "src/offscreen/index.html" } } },
});
