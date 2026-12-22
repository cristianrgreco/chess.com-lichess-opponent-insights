import { describeStreak } from "../analytics.js";

export function parsePerformance({ perf, stat } = {}, results = []) {
  return {
    lowestRating: stat?.lowest?.int ?? null,
    lowestRatingDateTime: stat?.lowest?.at ?? null,
    highestRating: stat?.highest?.int ?? null,
    highestRatingDateTime: stat?.highest?.at ?? null,
    currentRating: perf?.glicko?.rating ?? null,
    totalNumberOfGames: stat?.count?.all ?? 0,
    totalNumberOfDisconnects: stat?.count?.disconnects ?? 0,
    ...describeStreak(results),
  };
}
