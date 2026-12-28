import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { buildVersion, PACKAGES, REPO, serveWebsite } from "../show-before-after/build-version.mjs";
import { drawSheets } from "./sheets.mjs";

const PORT = 5240;
const USAGE = `usage: check.mjs <folder> [--product website|extension] [--only "part of a state's name"] [--quick]`;

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    product: { type: "string", multiple: true, default: Object.keys(PACKAGES) },
    only: { type: "string", default: "" },
    quick: { type: "boolean", default: false },
  },
});
if (positionals.length !== 1) {
  console.error(USAGE);
  process.exit(2);
}
const folder = path.resolve(positionals[0]);
const pictures = path.join(folder, "pictures");
for (const name of ["pictures", "sheets"]) rmSync(path.join(folder, name), { recursive: true, force: true });
mkdirSync(pictures, { recursive: true });

const version = await buildVersion({ ref: null, products: options.product, folder: path.join(folder, "builds") });
const server = options.product.includes("website") ? await serveWebsite(version, PORT) : null;
const codes = await Promise.all(options.product.map(visitEveryState));
await server?.stop();
rmSync(path.join(folder, "builds"), { recursive: true, force: true });

const states = readdirSync(pictures)
  .filter((name) => name.endsWith(".json"))
  .map((name) => JSON.parse(readFileSync(path.join(pictures, name), "utf8")));
reportProblems(states);
await drawSheets(states, folder);
console.log(
  `\n${states.length} pictures are in ${pictures}, and together on the sheets in ${path.join(folder, "sheets")}.`,
);
if (codes.some(Boolean)) console.log("Some states failed: see above. Nobody has looked at those.");
process.exit(codes.some(Boolean) ? 1 : 0);

function visitEveryState(product) {
  const cwd = path.join(REPO, PACKAGES[product]);
  const playwright = path.join(cwd, "node_modules/@playwright/test/cli.js");
  const config = path.join(import.meta.dirname, "playwright.config.mjs");
  const settings = {
    product,
    folder,
    isQuick: options.quick,
    build: version.extension,
    address: server ? `http://localhost:${server.port}` : undefined,
  };
  const only = options.only ? ["--grep", options.only] : [];
  const run = spawn(process.execPath, [playwright, "test", "--config", config, ...only], {
    cwd,
    env: { ...process.env, CHECK_EVERYTHING: JSON.stringify(settings) },
    stdio: "inherit",
  });
  return new Promise((resolve) => run.on("exit", (code) => resolve(code)));
}

function reportProblems(states) {
  const found = states.flatMap(({ name, look, problems }) => problems.map((problem) => ({ problem, name, look })));
  for (const [problem, places] of Map.groupBy(found, ({ problem }) => problem)) {
    console.log(`\n${problem}`);
    for (const [name, inState] of Map.groupBy(places, ({ name }) => name)) {
      console.log(`  ${name}: ${inState.map(({ look }) => look).join("; ")}`);
    }
  }
  console.log(`\n${new Set(found.map(({ problem }) => problem)).size} different problems measured.`);
}
