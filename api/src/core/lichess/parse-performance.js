/**
 * @param perfResponse the response from the Lichess performance statistics endpoint
 */
export function parsePerformance({ perf, stat } = {}) {
  const currentLosingStreak = stat?.resultStreak?.loss?.cur?.v ?? 0;

  return {
    lowestRating: stat?.lowest?.int ?? null,
    lowestRatingDateTime: stat?.lowest?.at ?? null,
    highestRating: stat?.highest?.int ?? null,
    highestRatingDateTime: stat?.highest?.at ?? null,
    currentRating: perf?.glicko?.rating ?? null,
    totalNumberOfGames: stat?.count?.all ?? 0,
    totalNumberOfDisconnects: stat?.count?.disconnects ?? 0,
    currentLosingStreak,
    currentWinningStreak: stat?.resultStreak?.win?.cur?.v ?? 0,
    tilt: currentLosingStreak >= 3,
  };
}
