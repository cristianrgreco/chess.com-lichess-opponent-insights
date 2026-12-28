import { createRequire } from "node:module";
import path from "node:path";
import { createI18n } from "../../../extensions/chrome/tests/chrome-messages.js";

export const REPO = path.resolve(import.meta.dirname, "../../..");
const EXTENSION = path.join(REPO, "extensions/chrome");

export async function openCode() {
  globalThis.chrome = { i18n: createI18n("en") };
  const { createServer } = createRequire(path.join(EXTENSION, "package.json"))("vite");
  const { resolve } = await import(path.join(EXTENSION, "vite.config.js"));
  const vite = await createServer({
    root: EXTENSION,
    configFile: false,
    resolve,
    appType: "custom",
    logLevel: "error",
    server: { middlewareMode: true, watch: null, ws: false },
  });
  return { load: (file) => vite.ssrLoadModule(path.join(REPO, file)), close: () => vite.close() };
}
