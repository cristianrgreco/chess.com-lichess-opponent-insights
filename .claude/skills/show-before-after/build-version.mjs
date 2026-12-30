import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

export const REPO = path.resolve(import.meta.dirname, "../../..");
export const PACKAGES = { website: "site", extension: "extensions/chrome" };
const NEEDED = ["site", "insights", "extensions/chrome"];
const NEEDED_FROM_THE_API = "api/src/core/metrics.js";

export const commitOf = (ref) =>
  execFileSync("git", ["rev-parse", "--short", `${ref}^{commit}`], { cwd: REPO, encoding: "utf8" }).trim();

export async function buildVersion({ ref, products, folder }) {
  const source = ref ? path.join(folder, "source") : REPO;
  mkdirSync(folder, { recursive: true });
  if (ref) await takeSource(ref, source);
  const builds = await Promise.all(products.map((product) => build(source, product, path.join(folder, product))));
  return { source, ...Object.fromEntries(products.map((product, i) => [product, builds[i]])) };
}

async function takeSource(ref, source) {
  const archive = `${source}.tar`;
  mkdirSync(source, { recursive: true });
  await run("git", ["archive", "--output", archive, ref, "--", ...NEEDED, NEEDED_FROM_THE_API], { cwd: REPO });
  await run("tar", ["-xf", archive, "-C", source]);
  await Promise.all(NEEDED.map((name) => installPackages(path.join(REPO, name), path.join(source, name))));
}

async function installPackages(here, there) {
  const lockOf = (folder) => readFileSync(path.join(folder, "package-lock.json"), "utf8");
  rmSync(path.join(there, "node_modules"), { recursive: true, force: true });
  if (lockOf(here) === lockOf(there)) symlinkSync(packagesIn(here), path.join(there, "node_modules"));
  else await run("npm", ["ci", "--prefer-offline"], { cwd: there });
}

function packagesIn(folder) {
  const packages = path.join(folder, "node_modules");
  if (!existsSync(packages)) throw new Error(`Run npm ci in ${path.relative(REPO, folder)} first`);
  return packages;
}

async function build(source, product, outDir) {
  const folder = path.join(source, PACKAGES[product]);
  const vite = path.join(packagesIn(folder), "vite/bin/vite.js");
  await run(process.execPath, [vite, "build", "--mode", "test", "--outDir", outDir, "--emptyOutDir"], { cwd: folder });
  return outDir;
}

export async function serveWebsite({ source, website }, port) {
  const { preview } = await import(path.join(REPO, "site/node_modules/vite/dist/node/index.js"));
  const server = await preview({
    root: path.join(source, PACKAGES.website),
    mode: "test",
    logLevel: "error",
    build: { outDir: website },
    preview: { port, strictPort: false, host: "localhost" },
  });
  return { port: server.httpServer.address().port, stop: () => server.close() };
}
