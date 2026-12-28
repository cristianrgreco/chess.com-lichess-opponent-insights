export function parsePerformance({ perf, stat } = {}) {
  const highest = Math.floor(perf?.glicko?.rating) > stat?.highest?.int ? null : stat?.highest;

  return {
    lowestRating: stat?.lowest?.int ?? null,
    lowestRatingDateTime: stat?.lowest?.at ?? null,
    highestRating: highest?.int ?? null,
    highestRatingDateTime: highest?.at ?? null,
    currentRating: perf?.glicko?.rating ?? null,
    totalNumberOfGames: stat?.count?.all ?? 0,
    totalNumberOfDisconnects: stat?.count?.disconnects ?? 0,
  };
}
