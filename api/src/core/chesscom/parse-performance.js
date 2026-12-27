import { describeStreak } from "../analytics.js";
import { chesscomDateToString } from "./utils.js";

export function parsePerformance(performance, games, gamesBeforeGap) {
  const results = games.map(({ result }) => result);
  const best = performance?.last?.rating > performance?.best?.rating ? null : performance?.best;

  return {
    lowestRating: performance?.last ? performance.last.rating - performance.last.rd : null,
    lowestRatingDateTime: null,
    highestRating: best?.rating ?? null,
    highestRatingDateTime: best ? chesscomDateToString(best.date) : null,
    currentRating: performance?.last ? performance.last.rating : null,
    totalNumberOfGames: games.length,
    totalNumberOfDisconnects: games.filter(({ result, ending }) => result !== "win" && ending === "abandoned").length,
    ...describeStreak(results, gamesBeforeGap),
  };
}
