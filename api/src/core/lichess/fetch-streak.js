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
  const readGames = (filters) => readGamesUntilResultsDiffer(authorisation, username, gameType, filters);
  const isLastPlayed = (game) => game?.lastMoveAt >= Date.parse(lastPlayed);

  const [latest, ...older] = latestGames.filter(didBothMove);
  const lastOtherResult = older.find((game) => parseResult(game, colour) !== parseResult(latest, colour));
  const listed = await readGames({
    perfType: gameType,
    ...(lastOtherResult && { since: lastOtherResult.createdAt }),
  });
  if (!listed.newestGame) {
    return UNKNOWN_STREAK;
  }
  const hasOlderGames = listed.gamesRead === MAX_GAMES;
  const describe = (rated) => describeStreak(rated, hasOlderGames ? rated.length : Infinity);
  if (isLastPlayed(listed.newestGame)) {
    return describe(listed.ratedGames);
  }

  const newer = await readGames({ max: MAX_GAMES, since: listed.newestGame.createdAt + 1 });
  if (!isLastPlayed(newer.newestGame) || newer.gamesRead === MAX_GAMES) {
    return UNKNOWN_STREAK;
  }
  return describe([...newer.ratedGames, ...listed.ratedGames]);
}

async function readGamesUntilResultsDiffer(authorisation, username, gameType, filters) {
  const allFilters = { ...filters, opening: true };
  const ratedGames = [];
  let newestGame;
  let gamesRead = 0;
  for await (const game of await exportGames(authorisation, username, allFilters, timeouts.lichessStatsMs)) {
    gamesRead++;
    if (game.perf === gameType) {
      newestGame ??= game;
      const colour = playerColour(game, username);
      if (game.rated && didBothMove(game) && colour) {
        ratedGames.push({ result: parseResult(game, colour), endedAt: game.lastMoveAt });
      }
    }
    const hasStreakEnded = ratedGames.at(-1)?.result !== ratedGames[0]?.result;
    if (hasStreakEnded || gamesRead === MAX_GAMES) {
      break;
    }
  }
  return { newestGame, ratedGames, gamesRead };
}
