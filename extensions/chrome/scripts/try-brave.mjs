import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BRAVE = "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser";
const DEFAULT_PAGES = ["https://www.chess.com/play/online", "https://lichess.org"];

const dist = path.resolve(import.meta.dirname, "..", "dist");
const home = path.join(os.homedir(), ".chess-analytics-brave");
const profile = path.join(home, "profile");
const extension = path.join(home, "extension");

const alreadyOpen = spawnSync("pgrep", ["-f", "--", `--user-data-dir=${profile}`]).status === 0;
if (alreadyOpen) {
  console.error("The test Brave is still open. Quit it with Cmd+Q, then run this again.");
  process.exit(1);
}

fs.rmSync(extension, { recursive: true, force: true });
fs.cpSync(dist, extension, { recursive: true });

const pages = process.argv.slice(2);
const brave = spawn(
  BRAVE,
  [
    `--user-data-dir=${profile}`,
    `--load-extension=${extension}`,
    "--no-first-run",
    "--no-default-browser-check",
    ...(pages.length > 0 ? pages : DEFAULT_PAGES),
  ],
  { stdio: "ignore" },
);
brave.on("error", (error) => {
  console.error(`Brave didn't start: ${error.message}`);
  process.exitCode = 1;
});
brave.on("spawn", () => console.log("Opened Brave with the extension. Quit it when you're done."));
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => brave.kill());
}
