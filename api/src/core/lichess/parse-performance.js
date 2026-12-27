import { describeStreak, UNKNOWN_STREAK } from "../analytics.js";

export function parsePerformance({ perf, stat } = {}) {
  return {
    lowestRating: stat?.lowest?.int ?? null,
    lowestRatingDateTime: stat?.lowest?.at ?? null,
    highestRating: stat?.highest?.int ?? null,
    highestRatingDateTime: stat?.highest?.at ?? null,
    currentRating: perf?.glicko?.rating ?? null,
    totalNumberOfGames: stat?.count?.all ?? 0,
    totalNumberOfDisconnects: stat?.count?.disconnects ?? 0,
    ...parseStreak(stat),
  };
}

function parseStreak({ count, resultStreak } = {}) {
  if (!count?.all || !resultStreak) {
    return UNKNOWN_STREAK;
  }
  return describeStreak(resultStreak.win.cur.v, resultStreak.loss.cur.v);
}
