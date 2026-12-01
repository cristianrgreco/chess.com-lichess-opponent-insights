/*
 * Calculations shared by both platforms once their data is in a common form.
 */

/**
 * Given the reasons a set of games ended (all wins, or all losses), returns the fraction that ended by
 * mate, resignation, and running out of time. Rates are `null` when there are no games.
 *
 * @param reasons e.g. ["resign", "mate", "resign"]
 * @param codes the platform's codes for each reason, e.g. { mate: "mate", resign: "resign", outOfTime: "outoftime" }
 */
export function calculateResultRates(reasons, codes) {
  const rate = (code) =>
    reasons.length === 0 ? null : reasons.filter((reason) => reason === code).length / reasons.length;

  return {
    mateRate: rate(codes.mate),
    resignRate: rate(codes.resign),
    outOfTimeRate: rate(codes.outOfTime),
  };
}

/**
 * Converts the clock times (seconds) after each of a player's moves, in chronological order, into
 * `[timeRemainingBeforeMove, timeTakenForMove]` pairs. The increment is added back so that moves in
 * increment games are not undercounted; rounding errors are removed and times are never negative.
 */
export function calculateMoveTimeDurations(clocks, increment = 0) {
  const durations = [];
  for (let i = 1; i < clocks.length; i++) {
    const timeRemaining = clocks[i - 1];
    const timeTaken = Math.max(0, roundToHundredths(clocks[i - 1] - clocks[i] + increment));
    durations.push([timeRemaining, timeTaken]);
  }
  return durations;
}

/** Every other element of a list of per-ply values, starting with white's or black's first move. */
export function valuesForColour(values, colour) {
  return values.filter((_, i) => i % 2 === (colour === "white" ? 0 : 1));
}

export const sortByNumberOfGamesDesc = (a, b) => b.insights.numberOfGames - a.insights.numberOfGames;

function roundToHundredths(value) {
  return Math.round(value * 100) / 100;
}
