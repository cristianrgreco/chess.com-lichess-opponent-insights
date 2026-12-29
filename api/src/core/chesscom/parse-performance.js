import { chesscomDateToString } from "./utils.js";

const FAR_ABOVE = 100;

export function countRatedGames(performance) {
  if (!performance) {
    return 0;
  }
  const { record } = performance;
  return record ? record.win + record.loss + record.draw : Infinity;
}

export function parsePerformance(performance, games, firstMonth) {
  const best = isPeakKnown(performance, firstMonth) ? performance.best : null;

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

function isPeakKnown(performance, firstMonth) {
  const { last, best } = performance ?? {};
  if (!best || last?.rating > best.rating) {
    return false;
  }
  const wasStillSettling = chesscomDateToString(best.date).startsWith(firstMonth);
  return !(wasStillSettling && best.rating - last?.rating >= FAR_ABOVE);
}
