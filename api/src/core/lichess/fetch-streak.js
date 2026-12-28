import { describeStreak, UNKNOWN_STREAK } from "../analytics.js";
import { timeouts } from "../upstream.js";
import { exportGames } from "./fetch-games.js";
import { hasStarted, parseResult } from "./parse-game.js";
import { playerColour } from "./utils.js";

const MAX_NEWER_GAMES = 30;

export async function fetchStreak(authorisation, username, gameType, { lastPlayed, latestGames, colour }) {
  if (!lastPlayed || gameType === "correspondence") {
    return UNKNOWN_STREAK;
  }
  const readResults = (filters) => readResultsUntilTheyDiffer(authorisation, username, gameType, filters);
  const isLastPlayed = (game) => game?.lastMoveAt >= Date.parse(lastPlayed);

  const [latest, ...older] = latestGames.filter(hasStarted);
  const lastOtherResult = older.find((game) => parseResult(game, colour) !== parseResult(latest, colour));
  const listed = await readResults({
    perfType: gameType,
    ...(lastOtherResult && { since: lastOtherResult.createdAt }),
  });
  if (isLastPlayed(listed.newestGame)) {
    return describeStreak(listed.results);
  }
  if (!listed.newestGame) {
    return UNKNOWN_STREAK;
  }

  const newer = await readResults({ max: MAX_NEWER_GAMES, since: listed.newestGame.createdAt + 1 });
  if (!isLastPlayed(newer.newestGame) || newer.gamesRead === MAX_NEWER_GAMES) {
    return UNKNOWN_STREAK;
  }
  return describeStreak([...newer.results, ...listed.results]);
}

async function readResultsUntilTheyDiffer(authorisation, username, gameType, filters) {
  const allFilters = { ...filters, opening: true, moves: false };
  const results = [];
  let newestGame;
  let gamesRead = 0;
  for await (const game of await exportGames(authorisation, username, allFilters, timeouts.lichessStatsMs)) {
    gamesRead++;
    if (game.perf !== gameType) {
      continue;
    }
    newestGame ??= game;
    const colour = playerColour(game, username);
    if (!game.rated || !hasStarted(game) || !colour) {
      continue;
    }
    results.push(parseResult(game, colour));
    if (results.at(-1) !== results[0]) {
      break;
    }
  }
  return { newestGame, results, gamesRead };
}
