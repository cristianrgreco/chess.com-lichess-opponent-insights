import { gameResult } from "./utils.js";

export function parseResults(games, colour) {
  return games.map((game) => gameResult(game, colour));
}
