import { describeStreak, UNKNOWN_STREAK } from "../analytics.js";
import { timeouts } from "../upstream.js";
import { exportGames } from "./fetch-games.js";
import { didBothMove, parseResult } from "./parse-game.js";
import { playerColour } from "./utils.js";

export const MAX_GAMES = 30;
export const LONGEST_SEARCH_DELAY_MS = 10 * 60 * 1000;

export async function fetchStreak(authorisation, username, gameType, { performance, latestGames, colour }) {
  const lastPlayed = Date.parse(performance.stat?.playStreak?.lastDate);
  if (!lastPlayed || gameType === "correspondence") {
    return UNKNOWN_STREAK;
  }

  const currentRating = Math.floor(performance.perf?.glicko?.rating);
  const isLastPlayed = (game) => game.lastMoveAt >= lastPlayed;
  const isLastRated = (game) => ratingAfter(game, username) === currentRating;
  const readGames = async (filters) =>
    Array.fromAsync(
      await exportGames(
        authorisation,
        username,
        { max: MAX_GAMES, ...filters, opening: true },
        timeouts.lichessStatsMs,
      ),
    );

  const searched = await readGames({
    perfType: gameType,
    rated: true,
    ...sinceLastOtherResult(latestGames, colour),
  });
  const [newest] = searched;
  if (!newest) {
    return UNKNOWN_STREAK;
  }
  const hasSearchCaughtUp = lastPlayed < Date.now() - LONGEST_SEARCH_DELAY_MS;
  if (isLastPlayed(newest) || (hasSearchCaughtUp && isLastRated(newest))) {
    return describeStreak(resultsOf(searched, username));
  }

  const newer = await readGames({ since: newest.createdAt + 1 });
  const newerOfType = newer.filter(({ perf }) => perf === gameType);
  const ratedGames = [...newerOfType.filter(({ rated }) => rated), ...searched];
  const hasEveryNewerGame = newer.length < MAX_GAMES && newerOfType.some(isLastPlayed);
  return hasEveryNewerGame || isLastRated(ratedGames[0])
    ? describeStreak(resultsOf(ratedGames, username))
    : UNKNOWN_STREAK;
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
