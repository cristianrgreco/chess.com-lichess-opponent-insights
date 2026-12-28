import { valuesForColour } from "../analytics.js";

export const ENDING_CODES = { mate: "mate", resign: "resign", outOfTime: "outoftime" };

export function parseGame(game, colour) {
  return {
    result: parseResult(game, colour),
    ending: game.status,
    opening: parseOpeningName(game.opening.name),
    accuracy: parseAccuracy(game, colour),
    clocks: valuesForColour(clocksAfterMoves(game), colour).map((centiseconds) => centiseconds / 100),
    increment: wentBerserk(game, colour) ? 0 : (game.clock?.increment ?? 0),
  };
}

export function didBothMove(game) {
  return Boolean(game.opening) && countMoves(game) > 1;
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

function countMoves({ moves }) {
  return moves.split(" ").length;
}

function clocksAfterMoves(game) {
  return (game.clocks ?? []).slice(0, countMoves(game));
}

function wentBerserk({ pgn }, colour) {
  return pgn.includes(colour === "white" ? '[WhiteBerserk "true"]' : '[BlackBerserk "true"]');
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
