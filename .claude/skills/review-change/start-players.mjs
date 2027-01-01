import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { buildVersion, commitOf, serveWebsite } from "../show-before-after/build-version.mjs";
import { findFourPlayers, LEVELS, readLevel } from "./find-four-players.mjs";

const FIRST_PORT = 5290;
const SITES = { chesscom: "Chess.com", lichess: "Lichess" };

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: { commit: { type: "string", default: "HEAD" } },
});
if (positionals.length !== 1) throw new Error("Give one folder outside the repo, for the players and the website");
const folder = path.resolve(positionals[0]);
mkdirSync(folder, { recursive: true });

const [website] = await Promise.all([
  buildVersion({ ref: commitOf(options.commit), products: ["website"], folder: path.join(folder, "build") }),
  findFourPlayers(folder),
]);
const { port } = await serveWebsite(website, FIRST_PORT);
writeFileSync(path.join(folder, "address.txt"), `http://localhost:${port}`);
rmSync(path.join(folder, "profiles"), { recursive: true, force: true });

for (const level of Object.keys(LEVELS)) {
  mkdirSync(path.join(folder, "scratch", level), { recursive: true });
  const { site, rating } = readLevel(folder, level);
  console.log(`${level}: a player rated ${rating} on ${SITES[site]}`);
}
console.log(`Ready at http://localhost:${port}, until this is stopped`);
