import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { buildVersion, commitOf, serveWebsite } from "../show-before-after/build-version.mjs";

const BRAVE = "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser";
const FIRST_PORT = 5190;
const KEPT_PROFILE = path.join(os.homedir(), ".chess-analytics-brave", "website-profile");

const { values: options, positionals: pages } = parseArgs({
  allowPositionals: true,
  options: {
    "with-main": { type: "boolean", default: false },
    "first-visit": { type: "boolean", default: false },
  },
});

const folder = mkdtempSync(path.join(os.tmpdir(), "try-website-"));
const profile = options["first-visit"] ? path.join(folder, "profile") : KEPT_PROFILE;
const isOpen = spawnSync("pgrep", ["-f", "--", `--user-data-dir=${profile}`]).status === 0;
if (isOpen) {
  rmSync(folder, { recursive: true });
  console.error("The Brave for the website is still open. Quit it with Cmd+Q, or add --first-visit to open another.");
  process.exit(1);
}

const versions = [
  { name: "this-branch", ref: null },
  ...(options["with-main"] ? [{ name: "main", ref: "origin/main" }] : []),
];
const built = await Promise.all(
  versions.map(({ name, ref }) => buildVersion({ ref, products: ["website"], folder: path.join(folder, name) })),
);

const servers = [];
const addresses = [];
for (const [i, { name, ref }] of versions.entries()) {
  const server = await serveWebsite(built[i], FIRST_PORT + i);
  servers.push(server);
  const origin = `http://${name}.localhost:${server.port}`;
  addresses.push(...(pages.length > 0 ? pages : ["/"]).map((page) => `${origin}/${page.replace(/^\//, "")}`));
  console.log(`${origin} is ${ref ? `${ref} (${commitOf(ref)})` : "the code in this folder"}`);
}

const brave = spawn(
  BRAVE,
  [`--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", ...addresses],
  { stdio: "ignore" },
);
brave.on("spawn", () => console.log("Opened Brave. Quit it with Cmd+Q when you're done, and the addresses stop too."));
brave.on("error", (error) => {
  console.error(`Brave didn't start: ${error.message}`);
  process.exitCode = 1;
  stop();
});
brave.on("exit", stop);
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.removeAllListeners(signal);
  process.on(signal, () => brave.kill());
}

async function stop() {
  await Promise.all(servers.map((server) => server.stop()));
  rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
