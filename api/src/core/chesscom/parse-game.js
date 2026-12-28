import { valuesForColour } from "../analytics.js";
import { flipColour } from "./utils.js";

export const ENDING_CODES = { mate: "checkmated", resign: "resigned", outOfTime: "timeout" };

export function parseGame(game, colour) {
  return {
    ...parseResult(game, colour),
    opening: { name: parseOpeningName(game) },
    clocks: valuesForColour(parseClocks(game.pgn), hasBlackStarted(game) ? flipColour(colour) : colour),
    increment: parseIncrement(game),
  };
}

export function parseAccuracy(game, colour) {
  return game.accuracies?.[colour];
}

export function parseResult(game, colour) {
  const playerCode = game[colour].result;
  const rivalCode = game[flipColour(colour)].result;
  if (playerCode === "win") {
    return { result: "win", ending: rivalCode };
  }
  return { result: rivalCode === "win" ? "lose" : "draw", ending: playerCode };
}

function parseOpeningName({ eco, pgn }) {
  const url = eco || pgn.match(/\[ECOUrl "(.*?)"]/)?.[1] || "";
  return url.split("/").pop().replace(/-/g, " ");
}

function parseClocks(pgn) {
  return Array.from(pgn.matchAll(/\[%clk (\d+):(\d{2}):(\d{2}(?:\.\d+)?)\]/g), ([, hours, minutes, seconds]) => {
    return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
  });
}

const hasBlackStarted = ({ initial_setup }) => initial_setup?.split(" ")[1] === "b";

function parseIncrement(game) {
  const timeControl = game.time_control ?? game.pgn.match(/\[TimeControl "(.*?)"]/)?.[1] ?? "";
  const [, increment] = timeControl.split("+");
  return increment ? Number(increment) : 0;
}
