import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { fromChesscom } from "../../../insights/src/parsers/chesscom.js";
import { fromLichess } from "../../../insights/src/parsers/lichess.js";
import { keepAnswers } from "../try-on-real-games/ask-sites.mjs";
import { FINDERS } from "../try-on-real-games/find-players.mjs";

export const LEVELS = {
  beginner: { site: "chesscom", ratings: [650, 850] },
  club: { site: "lichess", ratings: [1400, 1560] },
  strong: { site: "chesscom", ratings: [1750, 1950] },
  master: { site: "lichess", ratings: [2250, 2500] },
};
const GAMES = 30;
const FEWEST_LOSSES = 8;
const MOST_LOSSES = 22;
const FEWEST_SLOWER_GAMES = 20;
const SLOWER = new Set(["blitz", "rapid", "classical"]);
const MOST_MONTHS = 3;
const LICHESS_SPEEDS = "ultraBullet,bullet,blitz,rapid,classical";
const LONGEST_SEARCH_MS = 5 * 60_000;
const PAUSE_MS = 300;

export const readLevel = (folder, level) => JSON.parse(readFileSync(fileOf(folder, level), "utf8"));
const fileOf = (folder, level) => path.join(folder, "players", `${level}.json`);

export async function findFourPlayers(folder) {
  mkdirSync(path.join(folder, "players"), { recursive: true });
  const sites = keepAnswers(path.join(folder, "answers"));
  const until = Date.now() + LONGEST_SEARCH_MS;
  await Promise.all(Object.keys(READERS).map((site) => searchSite(folder, site, sites, until)));
  const missing = Object.keys(LEVELS).filter((level) => !existsSync(fileOf(folder, level)));
  if (missing.length > 0) throw new Error(`Nobody found for ${missing.join(", ")}: run this again to go on looking`);
}

async function searchSite(folder, site, sites, until) {
  const wanted = Object.keys(LEVELS).filter(
    (level) => LEVELS[level].site === site && !existsSync(fileOf(folder, level)),
  );
  const waiting = new Map();
  const seen = new Set();
  const isOver = () => wanted.length === 0 || Date.now() > until || sites.hasRefused(site);

  async function visit([username, { rating }]) {
    waiting.delete(username);
    seen.add(username);
    const player = await READERS[site](username).catch(() => null);
    await wait(PAUSE_MS);
    if (!player) return;
    for (const { players } of player.games) {
      const { name, rating: theirs } = players.opponent;
      if (name && theirs && !seen.has(name)) waiting.set(name, { rating: theirs });
    }
    const level = wanted.find((name) => distanceTo(name, rating) === 0);
    if (!level || !showsEnough(player.games)) return;
    wanted.splice(wanted.indexOf(level), 1);
    writeFileSync(fileOf(folder, level), JSON.stringify({ site, username, rating, answers: player.answers }));
  }

  if (isOver()) return;
  for await (const { username, rating } of FINDERS[site]()) {
    waiting.set(username, { rating });
    while (waiting.size > 0 && !isOver()) await visit(nearest(waiting, wanted));
    if (isOver()) return;
  }
}

function distanceTo(level, rating) {
  const [lowest, highest] = LEVELS[level].ratings;
  return Math.max(lowest - rating, rating - highest, 0);
}

function nearest(waiting, wanted) {
  const distance = ([, { rating }]) => Math.min(...wanted.map((level) => distanceTo(level, rating)));
  return [...waiting].reduce((best, player) => (distance(player) < distance(best) ? player : best));
}

function showsEnough(games) {
  const lost = games.filter(({ result }) => result === "lost").length;
  const slower = games.filter(({ speed }) => SLOWER.has(speed)).length;
  return games.length === GAMES && lost >= FEWEST_LOSSES && lost <= MOST_LOSSES && slower >= FEWEST_SLOWER_GAMES;
}

const READERS = {
  async chesscom(username) {
    const list = `https://api.chess.com/pub/player/${encodeURIComponent(username.toLowerCase())}/games/archives`;
    const months = JSON.parse(await ask(list)).archives.slice(-MOST_MONTHS);
    const answers = {};
    const games = [];
    for (const month of months.toReversed()) {
      answers[month] = await ask(month);
      games.push(
        ...JSON.parse(answers[month])
          .games.toSorted((a, b) => b.end_time - a.end_time)
          .map((game) => fromChesscom(game, username)),
      );
      if (games.filter(isPlayed).length >= GAMES) break;
    }
    answers[list] = JSON.stringify({ archives: months.filter((month) => answers[month]) });
    return { answers, games: games.filter(isPlayed).slice(0, GAMES) };
  },
  async lichess(username) {
    const settings = new URLSearchParams({ max: GAMES, clocks: true, perfType: LICHESS_SPEEDS });
    const address = `https://lichess.org/api/games/user/${encodeURIComponent(username)}?${settings}`;
    const body = await ask(address, "application/x-ndjson");
    const games = body
      .split("\n")
      .filter(Boolean)
      .map((line) => fromLichess(JSON.parse(line), { username }));
    return { answers: { [address]: body }, games: games.filter(isPlayed) };
  },
};

const isPlayed = (game) => game?.moves.length > 0;

async function ask(url, accept = "application/json") {
  const response = await fetch(url, { headers: { Accept: accept } });
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  return response.text();
}
