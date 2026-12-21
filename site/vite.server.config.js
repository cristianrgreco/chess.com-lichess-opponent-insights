import { defineConfig } from "vite";

export default defineConfig({
  publicDir: false,
  build: {
    ssr: "server/receive-report.js",
    outDir: "dist-server",
    rollupOptions: { output: { entryFileNames: "[name].mjs" } },
  },
});
