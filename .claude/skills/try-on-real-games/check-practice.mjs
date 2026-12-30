import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { keepAnswers } from "./ask-sites.mjs";
import { prepareComparing, reportMoves } from "./compare-moves.mjs";
import { openCode } from "./open-code.mjs";
import { preparePlaying, reportGoals } from "./play-goals.mjs";
import { runEngines } from "./run-engines.mjs";

const LATEST_GAMES = 20;
const MOVES_OF_A_KIND = 100;
const TELL_EVERY = 50;

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: { moves: { type: "string" } },
});
const folder = path.resolve(positionals[0] ?? "");
const playersFile = path.join(folder, "games.json");
if (!positionals[0] || !existsSync(playersFile)) {
  console.error("usage: check-practice.mjs <folder that try.mjs has filled with games> [--moves <per site and part>]");
  process.exit(2);
}

keepAnswers(path.join(folder, "answers"));
const code = await openCode("site");
const [{ readGames }, { analyseGame }, parts, playGoal, comparing] = await Promise.all([
  code.load("site/src/library/sites.js"),
  code.load("insights/src/analysis.js"),
  code.load("site/src/library/parts.js"),
  preparePlaying(code.load),
  prepareComparing(code.load),
]);
const players = JSON.parse(readFileSync(playersFile, "utf8"));
const lists = await Promise.all(
  players.map(({ site, username }) => readGames({ site, username, most: LATEST_GAMES }).catch(() => ({ games: [] }))),
);
const engines = await runEngines(folder);

const games = lists.flatMap((list) => list.games);
const sample = comparing.sampleMoves(games, Number(options.moves ?? MOVES_OF_A_KIND));
const compared = await work("moves compared", sample, comparing.compareMove);
reportMoves(compared.filter(Boolean));

const notWon = games.filter(({ result }) => result !== "won");
const readStory = async (game, engine) => [game, await analyseGame(game, engine, { onlyTheStory: true })];
const stories = new Map(await work("games read", notWon, readStory));
const storyOf = (game) => stories.get(game);
reportGoals(await work("positions played", lists.flatMap(findPositions), playGoal));
engines.stop();
await code.close();
process.exit(0);

function findPositions(list) {
  const rated = parts.findRated(list.games, storyOf);
  if (rated.length === 0) return [];
  const ratings = parts.ratingsNow(list.games);
  const { site, rating } = ratings[0];
  return parts
    .findParts({ games: rated, site, rating }, storyOf)
    .parts.flatMap(({ candidates }) =>
      candidates.map((position) => ({ position, level: parts.levelIn(position.game, ratings) })),
    );
}

async function work(name, items, doOne) {
  let done = 0;
  return Promise.all(
    items.map(async (item) => {
      const answer = await engines.use((engine) => doOne(item, engine));
      if (++done % TELL_EVERY === 0) console.error(`${done} of ${items.length} ${name}`);
      return answer;
    }),
  );
}
