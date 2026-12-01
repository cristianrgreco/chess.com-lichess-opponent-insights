import { calculateMoveTimeDurations, valuesForColour } from "../analytics.js";

/**
 * Per game, `[timeRemainingBeforeMove, timeTakenForMove]` in seconds for each of the player's moves.
 */
export function parseMoveTimes(games, colour) {
  return games.map((game) => {
    const clocks = valuesForColour(parseClocksFromPgn(game.pgn), colour);
    return calculateMoveTimeDurations(clocks, parseIncrement(game));
  });
}

/** Clock times in seconds after every move, e.g. `{[%clk 0:04:56.4]}` is 296.4. */
export function parseClocksFromPgn(pgn) {
  return Array.from(pgn.matchAll(/\[%clk (\d+):(\d{2}):(\d{2}(?:\.\d+)?)\]/g), ([, hours, minutes, seconds]) => {
    return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
  });
}

/** Seconds added per move, e.g. 2 for a "180+2" time control. */
export function parseIncrement(game) {
  const timeControl = game.time_control ?? game.pgn.match(/\[TimeControl "(.*?)"]/)?.[1] ?? "";
  const [, increment] = timeControl.split("+");
  return increment ? Number(increment) : 0;
}
