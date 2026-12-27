import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { workerConstants } from "./src/engine/stockfish-address.js";
import { resolve } from "./vitest.config.js";

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self'",
  "connect-src 'self' https://lichess.org https://api.chess.com",
  "img-src 'self' data:",
  "style-src 'self'",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

export default defineConfig({
  plugins: [react()],
  resolve,
  define: workerConstants,
  server: { port: 5180, strictPort: true, fs: { allow: [path.resolve(import.meta.dirname, "..")] } },
  preview: {
    port: 5180,
    strictPort: true,
    headers: { "Content-Security-Policy": CONTENT_SECURITY_POLICY, "Referrer-Policy": "no-referrer" },
  },
});
