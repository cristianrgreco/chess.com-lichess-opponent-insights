import { calculateMoveTimeDurations, valuesForColour } from "../analytics.js";

/**
 * Per game, `[timeRemainingBeforeMove, timeTakenForMove]` in seconds for each of the player's moves.
 * Lichess gives the clock after every move in centiseconds, and the increment in seconds.
 */
export function parseMoveTimes(games, colour) {
  return games.map((game) => {
    const clocks = valuesForColour(game.clocks ?? [], colour).map((centiseconds) => centiseconds / 100);
    return calculateMoveTimeDurations(clocks, game.clock?.increment ?? 0);
  });
}
