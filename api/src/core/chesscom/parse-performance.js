import { chesscomDateToString } from "./utils.js";

const FAR_ABOVE = 100;
const GAMES_TO_SETTLE = 10;

export function countRatedGames(performance) {
  if (!performance) {
    return 0;
  }
  const { record } = performance;
  return record ? record.win + record.loss + record.draw : Infinity;
}

export function parsePerformance(performance, games, archived) {
  const best = isPeakKnown(performance, archived) ? performance.best : null;

  return {
    lowestRating: performance?.last ? performance.last.rating - performance.last.rd : null,
    lowestRatingDateTime: null,
    highestRating: best?.rating ?? null,
    highestRatingDateTime: best ? chesscomDateToString(best.date) : null,
    currentRating: performance?.last ? performance.last.rating : null,
    totalNumberOfGames: games.length,
    totalNumberOfDisconnects: games.filter(({ result, ending }) => result !== "win" && ending === "abandoned").length,
  };
}

function isPeakKnown(performance, archived) {
  const { last, best } = performance ?? {};
  if (!best || last?.rating > best.rating) {
    return false;
  }
  return !(best.rating - last?.rating >= FAR_ABOVE && wasStillSettling(performance, archived));
}

function wasStillSettling({ best, ...performance }, { firstMonth, gamesInBothColours }) {
  if (chesscomDateToString(best.date).startsWith(firstMonth)) {
    return true;
  }
  const ratedGames = gamesInBothColours.filter(({ rated }) => rated);
  const gamesUntilBest = ratedGames.filter(({ end_time }) => end_time <= best.date).length;
  return ratedGames.length >= countRatedGames(performance) && gamesUntilBest <= GAMES_TO_SETTLE;
}
