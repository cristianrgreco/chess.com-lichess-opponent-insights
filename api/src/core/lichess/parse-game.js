import { valuesForColour } from "../analytics.js";

export const ENDING_CODES = { mate: "mate", resign: "resign", outOfTime: "outoftime" };

export function parseGame(game, colour) {
  return {
    result: parseResult(game, colour),
    ending: game.status,
    opening: parseOpeningName(game.opening.name),
    accuracy: parseAccuracy(game, colour),
    clocks: valuesForColour(game.clocks ?? [], colour).map((centiseconds) => centiseconds / 100),
    increment: game.clock?.increment ?? 0,
  };
}

export function hasStarted(game) {
  return Boolean(game.opening);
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
