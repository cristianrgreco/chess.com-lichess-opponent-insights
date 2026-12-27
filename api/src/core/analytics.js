export const NUMBER_OF_GAMES = 64;

const GAMES_LOST_ON_TILT = 3;

export const UNKNOWN_STREAK = describeStreak(null, null);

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

export function summariseAccuracy(accuracies) {
  const known = accuracies.filter((accuracy) => accuracy !== undefined);
  if (known.length === 0) {
    return null;
  }
  return { average: known.reduce((a, b) => a + b, 0) / known.length, numberOfGames: known.length };
}

export function valuesForColour(values, colour) {
  return values.filter((_, i) => i % 2 === (colour === "white" ? 0 : 1));
}

export function describeStreak(won, lost) {
  return { currentWinningStreak: won, currentLosingStreak: lost, tilt: lost >= GAMES_LOST_ON_TILT };
}

function roundToHundredths(value) {
  return Math.round(value * 100) / 100;
}
