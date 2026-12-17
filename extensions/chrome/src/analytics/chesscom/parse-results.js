import { flipColour } from "./utils.js";

export function parseResults(games, colour) {
  return games.map((game) => {
    if (game[colour].result === "win") return "win";
    return game[flipColour(colour)].result === "win" ? "lose" : "draw";
  });
}
