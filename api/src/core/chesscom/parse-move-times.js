import { calculateMoveTimeDurations, valuesForColour } from "../analytics.js";

export function parseMoveTimes(games, colour) {
  return games.map((game) => {
    const clocks = valuesForColour(parseClocksFromPgn(game.pgn), colour);
    return calculateMoveTimeDurations(clocks, parseIncrement(game));
  });
}

export function parseClocksFromPgn(pgn) {
  return Array.from(pgn.matchAll(/\[%clk (\d+):(\d{2}):(\d{2}(?:\.\d+)?)\]/g), ([, hours, minutes, seconds]) => {
    return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
  });
}

export function parseIncrement(game) {
  const timeControl = game.time_control ?? game.pgn.match(/\[TimeControl "(.*?)"]/)?.[1] ?? "";
  const [, increment] = timeControl.split("+");
  return increment ? Number(increment) : 0;
}
