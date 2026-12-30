import { createRequire } from "node:module";
import path from "node:path";
import { createI18n } from "../../../extensions/chrome/tests/chrome-messages.js";

export const REPO = path.resolve(import.meta.dirname, "../../..");
const EXTENSION = path.join(REPO, "extensions/chrome");
const SETTINGS = { "extensions/chrome": "vite.config.js", site: "vitest.config.js" };

export async function openCode(folder = "extensions/chrome") {
  globalThis.chrome = { i18n: createI18n("en") };
  const { createServer } = createRequire(path.join(EXTENSION, "package.json"))("vite");
  const root = path.join(REPO, folder);
  const { resolve } = await import(path.join(root, SETTINGS[folder]));
  const vite = await createServer({
    root,
    configFile: false,
    resolve,
    appType: "custom",
    logLevel: "error",
    server: { middlewareMode: true, watch: null, ws: false },
  });
  return { load: (file) => vite.ssrLoadModule(path.join(REPO, file)), close: () => vite.close() };
}
