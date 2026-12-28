import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { buildVersion, commitOf, PACKAGES, REPO, serveWebsite } from "./build-version.mjs";
import { findDifferences } from "./compare.mjs";

const FIRST_PORT = 5210;
const PLACES = {
  computer: "Website, on a computer",
  phone: "Website, on a phone",
  chesscom: "Extension, on Chess.com",
  lichess: "Extension, on Lichess",
};
const USAGE = `usage: capture.mjs start <folder>
       capture.mjs <folder> --title "Two to four words" --about "One sentence" [--side "Option B=<commit>"]... [--quick]`;

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    title: { type: "string" },
    about: { type: "string", default: "" },
    side: { type: "string", multiple: true, default: [] },
    quick: { type: "boolean", default: false },
  },
});
const isStarting = positionals[0] === "start";
const folder = positionals[isStarting ? 1 : 0] && path.resolve(positionals[isStarting ? 1 : 0]);
if (!folder || (!isStarting && !options.title)) {
  console.error(USAGE);
  process.exit(2);
}

if (isStarting) start();
else await capture();

function start() {
  mkdirSync(folder, { recursive: true });
  for (const product of Object.keys(PACKAGES)) {
    const file = path.join(folder, `${product}.spec.mjs`);
    if (existsSync(file)) continue;
    const scene = readFileSync(path.join(import.meta.dirname, "scenes", `${product}.spec.mjs`), "utf8");
    writeFileSync(file, scene.replaceAll("SKILL/", `${import.meta.dirname}/`));
    console.log(file);
  }
}

async function capture() {
  const products = Object.keys(PACKAGES).filter((product) => existsSync(path.join(folder, `${product}.spec.mjs`)));
  const sides = [
    { name: "Before", ref: "origin/main" },
    ...(options.side.length > 0 ? options.side.map(readSide) : [{ name: "After", ref: null }]),
  ];
  for (const name of ["shots", "page", "builds"]) rmSync(path.join(folder, name), { recursive: true, force: true });
  mkdirSync(path.join(folder, "shots"));

  const versions = await Promise.all(
    sides.map(({ ref }, i) => buildVersion({ ref, products, folder: path.join(folder, "builds", `${i}`) })),
  );
  const servers = products.includes("website")
    ? await Promise.all(versions.map((version, i) => serveWebsite(version, FIRST_PORT + i)))
    : [];
  const codes = await Promise.all(
    products.map((product) =>
      runScenes(product, {
        product,
        folder,
        isQuick: options.quick,
        sides: sides.map(({ name }, i) => ({
          name,
          build: versions[i].extension,
          address: servers[i] && `http://localhost:${servers[i].port}`,
        })),
      }),
    ),
  );
  await Promise.all(servers.map((server) => server.stop()));
  if (codes.some(Boolean)) process.exit(1);
  for (const name of ["builds", ...products.map((product) => `results-${product}`)]) {
    rmSync(path.join(folder, name), { recursive: true, force: true });
  }
  writePage(sides, readShots());
}

function readSide(side) {
  const [, name, ref] = side.match(/^(.+)=(.*)$/) ?? [];
  if (!name) throw new Error(`"${side}" should be "Name=<commit>", or "Name=" for the code in this folder`);
  return { name, ref: ref ? commitOf(ref) : null };
}

function runScenes(product, settings) {
  const cwd = path.join(REPO, PACKAGES[product]);
  const playwright = path.join(cwd, "node_modules/@playwright/test/cli.js");
  const config = path.join(import.meta.dirname, "playwright.config.mjs");
  const run = spawn(process.execPath, [playwright, "test", "--config", config], {
    cwd,
    env: { ...process.env, BEFORE_AFTER: JSON.stringify(settings) },
    stdio: "inherit",
  });
  return new Promise((resolve) => run.on("exit", (code) => resolve(code)));
}

function readShots() {
  const shots = path.join(folder, "shots");
  return readdirSync(shots)
    .filter((name) => name.endsWith(".json"))
    .map((name) => JSON.parse(readFileSync(path.join(shots, name), "utf8")));
}

function writePage(sides, shots) {
  const page = path.join(folder, "page");
  mkdirSync(page);
  for (const { file } of shots) cpSync(path.join(folder, "shots", file), path.join(page, file));

  const looks = Map.groupBy(shots, ({ name, place, theme, language }) => [name, place, theme, language].join("|"));
  const compared = Array.from(looks.values(), (shotsOfLook) => {
    const [before, ...after] = shotsOfLook.toSorted((a, b) => a.side - b.side);
    const { name, place, theme, language } = before;
    const differences = after.map((shot) => findDifferences(before.parts, shot.parts));
    report(`${name}. ${PLACES[place]}, ${theme}, ${language}`, sides, before, after, differences);
    const pictures = [before, ...after].map((shot, i) => ({
      ...shot,
      parts: undefined,
      marks: i === 0 ? differences.flatMap((found) => found.before) : differences[i - 1].after,
    }));
    return { name, place, theme, language, pictures };
  });

  const order = Object.keys(PLACES);
  compared.sort((a, b) => order.indexOf(a.place) - order.indexOf(b.place));
  const data = { sides: sides.map(({ name }) => name), places: PLACES, looks: compared };
  const template = readFileSync(path.join(import.meta.dirname, "page.html"), "utf8");
  const escape = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
  writeFileSync(
    path.join(page, "index.html"),
    template
      .replaceAll("{{title}}", () => escape(options.title))
      .replaceAll("{{about}}", () => escape(options.about))
      .replace("{{data}}", () => JSON.stringify(data).replaceAll("<", "\\u003c")),
  );
  console.log(`\nThe page is in ${page}, with ${readdirSync(page).length} files.`);
}

function report(look, sides, before, after, differences) {
  console.log(`\n${look}`);
  for (const [i, { width, height, screen }] of after.entries()) {
    if (screen) {
      console.log(`  ${sides[i + 1].name}: recorded. Watch it on the page.`);
      continue;
    }
    const { summary } = differences[i];
    const size = `${Math.round(before.width)}x${Math.round(before.height)} → ${Math.round(width)}x${Math.round(height)}`;
    console.log(`  ${sides[i + 1].name}: ${size}. ${summary.length === 0 ? "No difference found." : ""}`);
    for (const change of new Set(summary)) console.log(`    ${change}`);
  }
}
