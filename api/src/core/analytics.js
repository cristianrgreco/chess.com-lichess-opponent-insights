export function calculateResultRates(reasons, codes) {
  const rate = (code) =>
    reasons.length === 0 ? null : reasons.filter((reason) => reason === code).length / reasons.length;

  return {
    mateRate: rate(codes.mate),
    resignRate: rate(codes.resign),
    outOfTimeRate: rate(codes.outOfTime),
  };
}

export function calculateMoveTimeDurations(clocks, increment = 0) {
  const durations = [];
  for (let i = 1; i < clocks.length; i++) {
    const timeRemaining = clocks[i - 1];
    const timeTaken = Math.max(0, roundToHundredths(clocks[i - 1] - clocks[i] + increment));
    durations.push([timeRemaining, timeTaken]);
  }
  return durations;
}

export function valuesForColour(values, colour) {
  return values.filter((_, i) => i % 2 === (colour === "white" ? 0 : 1));
}

export function calculateStreak(results) {
  const [latest] = results;
  if (latest !== "win" && latest !== "lose") {
    return 0;
  }
  const length = results.findIndex((result) => result !== latest);
  const streak = length === -1 ? results.length : length;
  return latest === "win" ? streak : -streak;
}

export const sortByNumberOfGamesDesc = (a, b) => b.insights.numberOfGames - a.insights.numberOfGames;

function roundToHundredths(value) {
  return Math.round(value * 100) / 100;
}
