import { calculateMoveTimeDurations, valuesForColour } from "../analytics.js";

export function parseMoveTimes(games, colour) {
  return games.map((game) => {
    const clocks = valuesForColour(game.clocks ?? [], colour).map((centiseconds) => centiseconds / 100);
    return calculateMoveTimeDurations(clocks, game.clock?.increment ?? 0);
  });
}
