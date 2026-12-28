import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { createI18n } from "../../../extensions/chrome/tests/chrome-messages.js";
import { keepAnswers } from "./ask-sites.mjs";
import { FINDERS, shuffle } from "./find-players.mjs";
import { report } from "./report.mjs";
import { runEngines } from "./run-engines.mjs";

const REPO = path.resolve(import.meta.dirname, "../../..");
const EXTENSION = path.join(REPO, "extensions/chrome");
const GAMES_PER_PLAYER = 2;
const LATEST_GAMES = 20;
const DEALS = 50;
const TELL_EVERY = 10;
const FIRST_PLAYERS_PER_SITE = { games: 4, opponents: 10 };
const KINDS = Object.keys(FIRST_PLAYERS_PER_SITE);
const USAGE = `usage: try.mjs <folder> ${KINDS.join("|")} [--more <players per site>]`;

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: { more: { type: "string" } },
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
const questionFile = path.join(folder, `${kind}.mjs`);
if (!existsSync(questionFile)) copyFileSync(path.join(import.meta.dirname, "questions", `${kind}.mjs`), questionFile);
const { ask } = await import(pathToFileURL(questionFile));

const playersFile = path.join(folder, `${kind}.json`);
const players = existsSync(playersFile) ? JSON.parse(readFileSync(playersFile, "utf8")) : [];
const wantedPerSite = Number(options.more ?? (players.length > 0 ? 0 : FIRST_PLAYERS_PER_SITE[kind]));

const sites = keepAnswers(path.join(folder, "answers"));
globalThis.chrome = { i18n: createI18n("en") };
const { createServer } = createRequire(path.join(EXTENSION, "package.json"))("vite");
const { resolve } = await import(path.join(EXTENSION, "vite.config.js"));
const vite = await createServer({
  root: EXTENSION,
  configFile: false,
  resolve,
  appType: "custom",
  logLevel: "error",
  server: { middlewareMode: true, watch: null, ws: false },
});
const load = (file) => vite.ssrLoadModule(path.join(REPO, file));

const tryPlayer = { games: await prepareGames(), opponents: await prepareOpponents() }[kind];
const answers = [];
const problems = [];
const { log } = console;
console.log = () => {};
await Promise.all(Object.keys(FINDERS).map(trySite));
console.log = log;
await tryPlayer.stop();
await vite.close();
writeFileSync(playersFile, JSON.stringify(players, null, 2));
report({ answers, problems, players, requests: sites.requests() });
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
  const [{ readGames }, { analyseGame }, { createText }, text, truth] = await Promise.all([
    load("site/src/library/sites.js"),
    load("insights/src/analysis.js"),
    load("site/src/text/index.js"),
    load("site/src/text/describe.js"),
    import(path.join(REPO, "insights/tests/support/truth.js")),
  ]);
  const english = createText("en");
  const SHORTEST = 10;
  return {
    async read({ site, username }) {
      const { games } = await readGames({ site, username, most: LATEST_GAMES });
      return games.filter(({ moves }) => moves.length >= SHORTEST).slice(0, GAMES_PER_PLAYER);
    },
    async work(player, game) {
      const analysis = await engines.use((engine) => analyseGame(game, engine));
      const checks = [
        ...truth.checkHeadline(game, analysis),
        ...analysis.moments.flatMap((moment) => truth.checkReason(game, moment)),
        ...(analysis.hook ? truth.checkHook(game, analysis.hook) : []),
      ];
      const sentences = [
        `${text.describeHeadline(english, game, analysis)}.`,
        ...analysis.moments.map(
          (moment) =>
            `${text.moveName(game, moment.ply)}: ${text.describeMoment(english, game, analysis, moment).join(" ")}`,
        ),
      ];
      return {
        ...ask({ game, analysis, sentences, checks, player }),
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
      return {
        ...askAbout(answer, player),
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
