#!/usr/bin/env node
/*
 * Records real Chess.com and Lichess API responses into tests/fixtures, trimmed to a sensible size.
 *
 *   node scripts/record-fixtures.js
 *
 * The fixtures are public game data only. Re-recording changes the data, so unit tests with
 * hand-checked expectations against these files will need updating afterwards.
 *
 * Lichess games come from two sources:
 * - games.ndjson: a varied sample (draws, increments, every way of winning) from the latest finished
 *   blitz arena with increment. Tournament exports are public.
 * - user-games.ndjson: a player's games from the endpoint production uses. Lichess only allows this with
 *   authentication, so it's only recorded when LICHESS_PAT is set (a personal access token from
 *   https://lichess.org/account/oauth/token). Anonymous rating histories are also unreliable, so the
 *   token is used for those too when available.
 */
import fs from "node:fs/promises";
import path from "node:path";

const FIXTURES_DIR = path.resolve(import.meta.dirname, "..", "tests", "fixtures");
const CHESSCOM_USER = "leanbeansteenmachine";
const CHESSCOM_SAMPLE_USER = "Hikaru";
const LICHESS_USER = "Spaghetti_Spoghotti";
const LICHESS_GAMES_USER = "thibault";
// Needs a rating history that includes puzzles
const LICHESS_RATING_HISTORY_USER = "thibault";
const lichessAuthorisation = process.env.LICHESS_PAT ? { Authorization: `Bearer ${process.env.LICHESS_PAT}` } : {};

async function get(url, headers = {}) {
  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`GET ${url} failed with ${response.status}: ${(await response.text()).slice(0, 200)}`);
  }
  return response;
}

const getJson = async (url, headers) => (await get(url, headers)).json();

async function getNdjson(url, headers = {}) {
  const text = await (await get(url, { ...headers, Accept: "application/x-ndjson" })).text();
  return text
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line));
}

async function write(relativePath, content) {
  const file = path.join(FIXTURES_DIR, relativePath);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, typeof content === "string" ? content : JSON.stringify(content, null, 2) + "\n");
  console.log(`Wrote ${path.relative(process.cwd(), file)}`);
}

/** Keeps at most `perCategory` items per category, up to `max` items. */
function sampleByCategory(items, categoryOf, perCategory, max) {
  const counts = new Map();
  const sample = [];
  for (const item of items) {
    const category = categoryOf(item);
    if ((counts.get(category) ?? 0) < perCategory && sample.length < max) {
      counts.set(category, (counts.get(category) ?? 0) + 1);
      sample.push(item);
    }
  }
  return sample;
}

async function recordChesscom() {
  const base = `https://api.chess.com/pub/player/${CHESSCOM_USER}`;
  await write("chesscom/stats.json", await getJson(`${base}/stats`));

  // Only the latest few monthly archives, so fetching games has a bounded number of requests to mock
  const { archives } = await getJson(`${base}/games/archives`);
  const latestArchives = archives.slice(-3);
  await write("chesscom/archives.json", { archives: latestArchives });
  for (const archive of latestArchives) {
    const [year, month] = archive.split("/").slice(-2);
    await write(`chesscom/games-${year}-${month}.json`, await getJson(archive));
  }

  // A varied sample (increments, draws, variants, every kind of result) from a very active player
  const sampleArchives = (await getJson(`https://api.chess.com/pub/player/${CHESSCOM_SAMPLE_USER}/games/archives`))
    .archives;
  const { games } = await getJson(sampleArchives.at(-2));
  const sample = sampleByCategory(
    games,
    (game) => [game.rules, game.time_class, game.time_control, game.white.result, game.black.result].join("|"),
    1,
    40,
  );
  await write("chesscom/sample-games.json", { games: sample });
}

async function recordLichess() {
  await write("lichess/perf-blitz.json", await getJson(`https://lichess.org/api/user/${LICHESS_USER}/perf/blitz`));

  const ratingHistory = await getJson(
    `https://lichess.org/api/user/${LICHESS_RATING_HISTORY_USER}/rating-history`,
    lichessAuthorisation,
  );
  await write(
    "lichess/rating-history.json",
    ratingHistory.map(({ name, points }) => ({ name, points: points.slice(-3) })),
  );

  const params = "clocks=true&accuracy=true&opening=true";

  const { finished } = await getJson("https://lichess.org/api/tournament");
  const arena = finished.find((tournament) => tournament.perf?.key === "blitz" && tournament.clock.increment > 0);
  const arenaGames = await getNdjson(`https://lichess.org/api/tournament/${arena.id}/games?max=300&${params}`);
  const sample = sampleByCategory(
    arenaGames,
    (game) => [game.status, game.winner ?? "draw", game.opening?.name.includes(":") ?? "none"].join("|"),
    3,
    20,
  );
  await write("lichess/games.ndjson", toNdjson(sample));

  if (process.env.LICHESS_PAT) {
    const userGames = await getNdjson(
      `https://lichess.org/api/games/user/${LICHESS_GAMES_USER}?max=10&rated=true&perfType=blitz&color=white&${params}`,
      lichessAuthorisation,
    );
    await write("lichess/user-games.ndjson", toNdjson(userGames));
  } else {
    console.log("LICHESS_PAT is not set: not recording lichess/user-games.ndjson");
  }
}

const toNdjson = (values) => values.map((value) => JSON.stringify(value)).join("\n") + "\n";

const only = process.argv[2]; // "chesscom" or "lichess" to record one platform
if (!only || only === "chesscom") {
  await recordChesscom();
}
if (!only || only === "lichess") {
  await recordLichess();
}
