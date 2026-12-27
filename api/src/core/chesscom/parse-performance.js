import { describeStreak } from "../analytics.js";
import { chesscomDateToString } from "./utils.js";

export function parsePerformance(performance, games, gamesBeforeGap) {
  const results = games.map(({ result }) => result);

  return {
    lowestRating: performance?.last ? performance.last.rating - performance.last.rd : null,
    lowestRatingDateTime: null,
    highestRating: performance?.best?.rating ?? null,
    highestRatingDateTime: performance?.best ? chesscomDateToString(performance.best.date) : null,
    currentRating: performance?.last ? performance.last.rating : null,
    totalNumberOfGames: games.length,
    totalNumberOfDisconnects: games.filter(({ result, ending }) => result !== "win" && ending === "abandoned").length,
    ...describeStreak(results, gamesBeforeGap),
  };
}
