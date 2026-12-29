import { describeStreak, UNKNOWN_STREAK } from "../analytics.js";
import { timeouts } from "../upstream.js";
import { exportGames } from "./fetch-games.js";
import { didBothMove, parseResult } from "./parse-game.js";
import { playerColour } from "./utils.js";

export const MAX_GAMES = 30;

export async function fetchStreak(authorisation, username, gameType, { lastPlayed, latestGames, colour }) {
  if (!lastPlayed || gameType === "correspondence") {
    return UNKNOWN_STREAK;
  }
  const readResults = (filters) => readResultsUntilTheyDiffer(authorisation, username, gameType, filters);
  const isLastPlayed = (game) => game?.lastMoveAt >= Date.parse(lastPlayed);

  const [latest, ...older] = latestGames.filter(didBothMove);
  const lastOtherResult = older.find((game) => parseResult(game, colour) !== parseResult(latest, colour));
  const listed = await readResults({
    perfType: gameType,
    ...(lastOtherResult && { since: lastOtherResult.createdAt }),
  });
  if (!listed.newestGame) {
    return UNKNOWN_STREAK;
  }
  const hasOlderGames = listed.gamesRead === MAX_GAMES;
  const describe = (results) => describeStreak(results, hasOlderGames ? results.length : Infinity);
  if (isLastPlayed(listed.newestGame)) {
    return describe(listed.results);
  }

  const newer = await readResults({ since: listed.newestGame.createdAt + 1 });
  if (!isLastPlayed(newer.newestGame) || newer.gamesRead === MAX_GAMES) {
    return UNKNOWN_STREAK;
  }
  return describe([...newer.results, ...listed.results]);
}

async function readResultsUntilTheyDiffer(authorisation, username, gameType, filters) {
  const allFilters = { max: MAX_GAMES, ...filters, opening: true };
  const results = [];
  let newestGame;
  let gamesRead = 0;
  for await (const game of await exportGames(authorisation, username, allFilters, timeouts.lichessStatsMs)) {
    gamesRead++;
    if (game.perf === gameType) {
      newestGame ??= game;
      const colour = playerColour(game, username);
      if (game.rated && didBothMove(game) && colour) {
        results.push(parseResult(game, colour));
      }
    }
    const hasStreakEnded = results.at(-1) !== results[0];
    if (hasStreakEnded || gamesRead === MAX_GAMES) {
      break;
    }
  }
  return { newestGame, results, gamesRead };
}
