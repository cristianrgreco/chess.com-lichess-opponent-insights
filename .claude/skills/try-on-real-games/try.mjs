import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { keepAnswers } from "./ask-sites.mjs";
import { compareSentences, isKept, keepSentences } from "./compare-sentences.mjs";
import { prepareExplaining } from "./explain-game.mjs";
import { FINDERS, shuffle } from "./find-players.mjs";
import { openCode, REPO } from "./open-code.mjs";
import { report } from "./report.mjs";
import { runEngines } from "./run-engines.mjs";

const GAMES_PER_PLAYER = 2;
const LATEST_GAMES = 20;
const DEALS = 50;
const TELL_EVERY = 10;
const FIRST_PLAYERS_PER_SITE = { games: 4, opponents: 10 };
const KINDS = Object.keys(FIRST_PLAYERS_PER_SITE);
const USAGE = `usage: try.mjs <folder> ${KINDS.join("|")} [--more <players per site>] [--keep <name>] [--against <name>]`;

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: { more: { type: "string" }, keep: { type: "string" }, against: { type: "string" } },
});
const [folderName, kind] = positionals;
if (!folderName || !KINDS.includes(kind)) {
  console.error(USAGE);
  process.exit(2);
}

const folder = path.resolve(folderName);
if (folder.startsWith(`${REPO}${path.sep}`)) {
  console.error(
    "Keep the sample outside the repository: it names real players, and everything in the repository is public.",
  );
  process.exit(2);
}
mkdirSync(folder, { recursive: true });
if (options.against && !isKept(folder, options.against)) {
  console.error(
    `Nothing was kept as "${options.against}". Run the code to compare with first, with --keep ${options.against}.`,
  );
  process.exit(2);
}
const questionFile = path.join(folder, `${kind}.mjs`);
if (!existsSync(questionFile)) copyFileSync(path.join(import.meta.dirname, "questions", `${kind}.mjs`), questionFile);
const { ask } = await import(pathToFileURL(questionFile));

const playersFile = path.join(folder, `${kind}.json`);
const players = existsSync(playersFile) ? JSON.parse(readFileSync(playersFile, "utf8")) : [];
const wantedPerSite = Number(options.more ?? (players.length > 0 ? 0 : FIRST_PLAYERS_PER_SITE[kind]));

const sites = keepAnswers(path.join(folder, "answers"));
const { load, close } = await openCode();

const tryPlayer = { games: await prepareGames(), opponents: await prepareOpponents() }[kind];
const answers = [];
const problems = [];
const { log } = console;
console.log = () => {};
await Promise.all(Object.keys(FINDERS).map(trySite));
console.log = log;
await tryPlayer.stop();
await close();
writeFileSync(playersFile, JSON.stringify(players, null, 2));
report({ answers, problems, players, requests: sites.requests() });
if (options.keep) keepSentences(folder, options.keep, answers);
if (options.against) compareSentences(folder, options.against, answers);
process.exit(0);

async function trySite(site) {
  const running = [];
  const attempt = async (player) => {
    try {
      const { read, work } = tryPlayer;
      const found = await read(player);
      running.push(
        Promise.all(found.map((item) => work(player, item)))
          .then((all) => all.forEach(addAnswer))
          .catch((err) => problems.push(`${player.username}: ${err.stack}`)),
      );
      return true;
    } catch (err) {
      problems.push(`${player.username}: ${err.message}`);
      return false;
    }
  };

  for (const player of players.filter((known) => known.site === site)) await attempt(player);
  try {
    await addPlayers(site, attempt);
  } catch (err) {
    problems.push(err.message);
  }
  if (sites.hasRefused(site)) problems.push(`${site} asked for fewer requests. Wait a minute before using --more.`);
  await Promise.all(running);
}

function addAnswer(answer) {
  answers.push(answer);
  if (answers.length % TELL_EVERY === 0) console.error(`${answers.length} read`);
}

async function addPlayers(site, attempt) {
  if (wantedPerSite === 0) return;
  let added = 0;
  for await (const player of FINDERS[site]()) {
    const isKnown = players.some((known) => known.site === site && known.username === player.username);
    if (!isKnown && (await attempt(player))) {
      players.push(player);
      added++;
    }
    if (added === wantedPerSite || sites.hasRefused(site)) return;
  }
}

async function prepareGames() {
  if (kind !== "games") return null;
  const engines = await runEngines(folder);
  const { readGames } = await load("site/src/library/sites.js");
  const explain = await prepareExplaining(load);
  const SHORTEST = 10;
  return {
    async read({ site, username }) {
      const { games } = await readGames({ site, username, most: LATEST_GAMES });
      return games.filter(({ moves }) => moves.length >= SHORTEST).slice(0, GAMES_PER_PLAYER);
    },
    async work(player, game) {
      const { analysis, checks, sentences } = await engines.use((engine) => explain(game, engine));
      return {
        ...ask({ game, analysis, sentences, checks, player }),
        sentences,
        site: game.site,
        rating: game.players.you.rating,
        link: linkTo(game),
      };
    },
    stop: () => engines.stop(),
  };
}

async function prepareOpponents() {
  if (kind !== "opponents") return null;
  const [chesscom, lichess, { summarise }, { findInsights }] = await Promise.all([
    import(path.join(REPO, "api/src/core/chesscom/fetch-analytics.js")),
    import(path.join(REPO, "api/src/core/lichess/fetch-analytics.js")),
    load("extensions/chrome/src/shared/summary.js"),
    load("extensions/chrome/src/shared/insights.js"),
  ]);
  const askAbout = (answer, player) => {
    const summary = summarise(answer);
    return ask({ summary, insights: findInsights(summary, player.gameType), answer, player });
  };
  return {
    async read({ site, username, gameType, colour }) {
      return [
        site === "lichess"
          ? await lichess.fetchAnalytics(undefined, username, gameType, colour)
          : await chesscom.fetchAnalytics(username, gameType, colour),
      ];
    },
    async work(player, answer) {
      const { site, username, gameType, colour, rating } = player;
      const asked = askAbout(answer, player);
      return {
        ...asked,
        sentences: [asked.detail ?? "(nothing)"],
        byLuck: Array.from({ length: DEALS }, () => askAbout(dealResults(answer), player).says),
        site,
        rating,
        link: `${linkToPlayer(site, username)} (${gameType}, ${colour})`,
      };
    },
    stop() {},
  };
}

function dealResults(answer) {
  const { openings } = answer.games;
  const results = shuffle(
    openings.flatMap(({ insights: { totals } }) =>
      ["win", "draw", "lose"].flatMap((result) => Array(totals[result]).fill(result)),
    ),
  );
  const deal = (opening) => {
    const { win, draw, lose } = opening.insights.totals;
    const totals = { win: 0, draw: 0, lose: 0 };
    for (const result of results.splice(0, win + draw + lose)) totals[result]++;
    return { ...opening, insights: { ...opening.insights, totals } };
  };
  return { ...answer, games: { ...answer.games, openings: openings.map(deal) } };
}

function linkTo({ site, id, side }) {
  return site === "lichess" ? `https://lichess.org/${id}/${side}` : `https://www.chess.com/game/live/${id}`;
}

function linkToPlayer(site, username) {
  return site === "lichess" ? `https://lichess.org/@/${username}` : `https://www.chess.com/member/${username}`;
}
