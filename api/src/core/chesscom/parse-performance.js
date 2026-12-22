import { describeStreak } from "../analytics.js";
import { chesscomDateToString } from "./utils.js";

export function parsePerformance(performance, games, gamesBeforeGap) {
  const results = games.map(({ result }) => result);

  return {
    lowestRating: performance?.last ? performance.last.rating - performance.last.rd : null,
    lowestRatingDateTime: null,
    ...calculateHighestRating(performance),
    currentRating: performance?.last ? performance.last.rating : null,
    totalNumberOfGames: games.length,
    totalNumberOfDisconnects: games.filter(({ result, ending }) => result !== "win" && ending === "abandoned").length,
    ...describeStreak(results, gamesBeforeGap),
  };
}

function calculateHighestRating(performance) {
  if (performance?.best) {
    return {
      highestRating: performance.best.rating,
      highestRatingDateTime: chesscomDateToString(performance.best.date),
    };
  } else {
    return {
      highestRating: performance?.last ? performance.last.rating + performance.last.rd : null,
      highestRatingDateTime: performance?.last ? chesscomDateToString(performance.last.date) : null,
    };
  }
}
