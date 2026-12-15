import { chromium } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  LIVE_CHESSCOM_GAME_URL,
  LIVE_LICHESS_URL,
  setLichessAccessToken,
  turnSpectatorIntoPlayer,
} from "../tests/e2e/fixtures.js";

const dist = path.resolve(import.meta.dirname, "..", "dist");
const extension = fs.mkdtempSync(path.join(os.tmpdir(), "try-extension-"));
fs.cpSync(dist, extension, { recursive: true });

const context = await chromium.launchPersistentContext("", {
  channel: "chromium",
  headless: false,
  viewport: null,
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
});
const serviceWorker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
if (process.env.LICHESS_PAT) {
  await setLichessAccessToken(serviceWorker, process.env.LICHESS_PAT);
}
await context.addInitScript(turnSpectatorIntoPlayer);

const chesscom = context.pages()[0] ?? (await context.newPage());
const lichess = await context.newPage();
await Promise.all([
  chesscom.goto(LIVE_CHESSCOM_GAME_URL, { waitUntil: "commit" }),
  lichess.goto(LIVE_LICHESS_URL, { waitUntil: "commit" }),
]);
console.log("Opened Chess.com and Lichess with the extension. Close the window when you're done.");

let browserClosed = false;
context.on("close", () => (browserClosed = true));
await new Promise((resolve) => {
  const resolveWhenNoPages = () => context.pages().length === 0 && resolve();
  context.on("close", resolve);
  context.on("page", (page) => page.on("close", resolveWhenNoPages));
  for (const page of context.pages()) {
    page.on("close", resolveWhenNoPages);
  }
});
try {
  await context.close();
} catch (error) {
  if (!browserClosed) {
    throw error;
  }
}
fs.rmSync(extension, { recursive: true });
