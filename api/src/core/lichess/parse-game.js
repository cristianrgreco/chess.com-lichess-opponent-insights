import { valuesForColour } from "../analytics.js";

export const ENDING_CODES = { mate: "mate", resign: "resign", outOfTime: "outoftime" };

export function parseGame(game, colour) {
  const clocks = valuesForColour(clocksAfterMoves(game), colour).map((centiseconds) => centiseconds / 100);
  return {
    result: parseResult(game, colour),
    ending: game.status,
    opening: parseOpeningName(game.opening.name),
    accuracy: parseAccuracy(game, colour),
    clocks,
    increment: wentBerserk(clocks, game.clock) ? 0 : (game.clock?.increment ?? 0),
  };
}

export function hasStarted(game) {
  return Boolean(game.opening) && game.status !== "noStart";
}

export function parseAccuracy(game, colour) {
  return game.players[colour]?.analysis?.accuracy;
}

export function parseResult({ winner }, colour) {
  if (!winner) {
    return "draw";
  }
  return winner === colour ? "win" : "lose";
}

function clocksAfterMoves({ clocks = [], moves }) {
  return moves === undefined ? clocks : clocks.slice(0, moves.split(" ").length);
}

function wentBerserk([firstClock], clock) {
  return firstClock <= clock?.initial / 2 + 1;
}

function parseOpeningName(openingName) {
  const separatorIndex = openingName.indexOf(": ");
  if (separatorIndex === -1) {
    return { name: openingName };
  }
  return {
    name: openingName.slice(0, separatorIndex),
    variationName: openingName.slice(separatorIndex + 2),
  };
}
