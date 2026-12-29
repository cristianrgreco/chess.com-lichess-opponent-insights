import { describeStreak, UNKNOWN_STREAK } from "../analytics.js";
import { timeouts } from "../upstream.js";
import { exportGames } from "./fetch-games.js";
import { didBothMove, parseResult } from "./parse-game.js";
import { playerColour } from "./utils.js";

export const MAX_STREAK = 30;
export const MAX_NEWER_GAMES = 15;

export async function fetchStreak(authorisation, username, gameType, { performance, latestGames, colour }) {
  const lastPlayed = Date.parse(performance.stat?.playStreak?.lastDate);
  if (!lastPlayed || gameType === "correspondence") {
    return UNKNOWN_STREAK;
  }

  const currentRating = Math.floor(performance.perf?.glicko?.rating);
  const isLastPlayed = (game) => game.lastMoveAt >= lastPlayed;
  const isLastRated = (game) => ratingAfter(game, username) === currentRating;
  const describe = (games) => describeStreak(resultsOf(games, username).slice(0, MAX_STREAK));
  const exportFiltered = (filters) =>
    exportGames(authorisation, username, { ...filters, opening: true }, timeouts.lichessStatsMs);

  const searched = [];
  for await (const game of await exportFiltered({
    max: MAX_STREAK,
    perfType: gameType,
    rated: true,
    ...sinceLastOtherResult(latestGames, colour),
  })) {
    searched.push(game);
    const hasStreakEnded = new Set(resultsOf(searched, username)).size > 1;
    if (hasStreakEnded) {
      break;
    }
  }
  const [newest] = searched;
  if (!newest) {
    return UNKNOWN_STREAK;
  }
  if (isLastPlayed(newest)) {
    return describe(searched);
  }

  const newer = await Array.fromAsync(await exportFiltered({ max: MAX_NEWER_GAMES, since: newest.createdAt + 1 }));
  const searchedIds = new Set(searched.map(({ id }) => id));
  const newerOfType = newer.filter(({ id, perf }) => perf === gameType && !searchedIds.has(id));
  const ratedGames = [...newerOfType.filter(({ rated }) => rated), ...searched];
  const hasEveryNewerGame = newer.length < MAX_NEWER_GAMES;
  const isUpToDate = hasEveryNewerGame ? newerOfType.some(isLastPlayed) : isLastRated(ratedGames[0]);
  return isUpToDate ? describe(ratedGames) : UNKNOWN_STREAK;
}

function sinceLastOtherResult(latestGames, colour) {
  const [latest, ...older] = latestGames.filter(didBothMove);
  const lastOther = older.find((game) => parseResult(game, colour) !== parseResult(latest, colour));
  return lastOther && { since: lastOther.createdAt };
}

function resultsOf(games, username) {
  return games
    .filter((game) => didBothMove(game) && playerColour(game, username))
    .map((game) => parseResult(game, playerColour(game, username)));
}

function ratingAfter(game, username) {
  const { rating, ratingDiff = 0 } = game.players[playerColour(game, username)] ?? {};
  return rating + ratingDiff;
}
