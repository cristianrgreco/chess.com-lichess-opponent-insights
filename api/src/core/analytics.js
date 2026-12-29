export const NUMBER_OF_GAMES = 64;
export const ENOUGH_GAMES = 40;
export const FEWEST_GAMES = 10;

export const UNKNOWN_STREAK = { currentLosingStreak: null, currentWinningStreak: null, tilt: false };

const LOSSES_FOR_TILT = 3;
const BREAK_THAT_ENDS_TILT_MS = 60 * 60 * 1000;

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

export function describeStreak(games, gamesBeforeGap = Infinity) {
  const streak = calculateStreak(games.map(({ result }) => result));
  if (Math.abs(streak) >= gamesBeforeGap) {
    return UNKNOWN_STREAK;
  }
  return {
    currentLosingStreak: Math.max(0, -streak),
    currentWinningStreak: Math.max(0, streak),
    tilt: streak <= -LOSSES_FOR_TILT && isWithoutBreaks(games.slice(0, LOSSES_FOR_TILT)),
  };
}

function isWithoutBreaks(newestGames) {
  const times = [Date.now(), ...newestGames.map(({ endedAt }) => endedAt)];
  return newestGames.every(({ endedAt }, i) => times[i] - endedAt < BREAK_THAT_ENDS_TILT_MS);
}

function calculateStreak(results) {
  const [latest] = results;
  if (latest !== "win" && latest !== "lose") {
    return 0;
  }
  const length = results.findIndex((result) => result !== latest);
  const streak = length === -1 ? results.length : length;
  return latest === "win" ? streak : -streak;
}

function roundToHundredths(value) {
  return Math.round(value * 100) / 100;
}
