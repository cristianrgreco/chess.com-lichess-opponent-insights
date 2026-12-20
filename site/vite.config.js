import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { resolve } from "./vitest.config.js";

export default defineConfig({
  plugins: [react()],
  resolve,
  server: { port: 5180, strictPort: true, fs: { allow: [path.resolve(import.meta.dirname, "..")] } },
  preview: { port: 5180, strictPort: true },
});
