import { calculateStreak } from "../analytics.js";
import { parseResults } from "./parse-results.js";
import { chesscomDateToString } from "./utils.js";

export function parsePerformance(statsResponse, games, gameType, colour, gamesBeforeGap = Infinity) {
  const performance = statsResponse[`chess_${gameType}`];
  const currentStreak = calculateStreak(parseResults(games, colour));
  const streakReachesGap = Math.abs(currentStreak) >= gamesBeforeGap;

  return {
    lowestRating: performance?.last ? performance.last.rating - performance.last.rd : null,
    lowestRatingDateTime: null,
    ...calculateHighestRating(performance),
    currentRating: performance?.last ? performance.last.rating : null,
    totalNumberOfGames: games.length,
    totalNumberOfDisconnects: games.filter((game) => game[colour].result === "abandoned").length,
    currentLosingStreak: streakReachesGap ? null : Math.max(0, -currentStreak),
    currentWinningStreak: streakReachesGap ? null : Math.max(0, currentStreak),
    tilt: !streakReachesGap && currentStreak <= -3,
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
