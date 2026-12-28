import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { keepAnswers } from "./ask-sites.mjs";
import { shuffle } from "./find-players.mjs";
import { openCode } from "./open-code.mjs";
import { runEngines } from "./run-engines.mjs";

const GAMES = 20;
const LATEST_GAMES = 20;
const REAL_SLIP = 12;
const DEEP = 100_000;

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: { games: { type: "string" } },
});
const folder = path.resolve(positionals[0] ?? "");
const playersFile = path.join(folder, "games.json");
if (!positionals[0] || !existsSync(playersFile)) {
  console.error("usage: check-causes.mjs <folder that try.mjs has filled with games> [--games <number>]");
  process.exit(2);
}

keepAnswers(path.join(folder, "answers"));
const code = await openCode();
const [{ readGames }, { explainCostliest, NODES }, { explainMissedWin }, { winningChance }] = await Promise.all([
  code.load("site/src/library/sites.js"),
  code.load("insights/src/analysis.js"),
  code.load("insights/src/explain.js"),
  code.load("insights/src/chances.js"),
]);
const players = JSON.parse(readFileSync(playersFile, "utf8"));
const lists = await Promise.all(
  players.map(({ site, username }) => readGames({ site, username, most: LATEST_GAMES }).catch(() => ({ games: [] }))),
);
const games = shuffle(lists.flatMap((list) => list.games)).slice(0, Number(options.games ?? GAMES));

const dropOf = (before, after) => winningChance(before) - (100 - winningChance(after));
const engines = await runEngines(folder);
const found = await Promise.all(games.map((game) => engines.use((engine) => findCases(game, engine))));
engines.stop();
await code.close();
report(found.flat());
process.exit(0);

async function findCases({ moves, positions }, engine) {
  const last = moves.length - 1;
  const quick = [];
  for (const fen of positions.slice(0, last + 1)) quick.push(await engine.evaluate(fen, NODES.read));
  const cases = [];
  for (let ply = 0; ply < last; ply++) {
    if (dropOf(quick[ply], quick[ply + 1]) < REAL_SLIP) continue;
    const [fen, next] = [positions[ply], positions[ply + 1]];
    const before = await engine.evaluate(fen, NODES.recheck);
    const after = await engine.evaluate(next, NODES.recheck);
    const question = { fen, san: moves[ply].san, before, after };
    const missed = dropOf(before, after) < REAL_SLIP ? null : explainMissedWin(question);
    if (!missed) continue;
    const told = await explainCostliest(engine, question, true);
    const right = await explainCostliest(engine, question, true, DEEP);
    cases.push({ fen, san: question.san, missed, told, right });
  }
  return cases;
}

function report(cases) {
  const wrong = cases.filter(({ told, right }) => told.kind !== right.kind);
  const missed = cases.filter(({ right, missed: win }) => right.kind === win.kind);
  console.log(`${cases.length} moves in ${games.length} games both lost something and missed a win.`);
  console.log(`The missed win cost more in ${missed.length} of them, by a deeper search.`);
  console.log(`The right cause was told in ${cases.length - wrong.length} of ${cases.length}.`);
  for (const { fen, san, told, right } of wrong) {
    console.log(`\n  ${san} is told as ${told.kind}, and ${right.kind} cost more (best ${right.best})\n    ${fen}`);
  }
}
