import { calculateResultRates } from "../analytics.js";
import { flipColour } from "./utils.js";

const LOSING_RESULTS = { mate: "checkmated", resign: "resigned", outOfTime: "timeout" };

export function parseGameStats(games, colour) {
  const rivalColour = flipColour(colour);
  const wins = games.filter((game) => game[colour].result === "win");
  const losses = games.filter((game) => game[rivalColour].result === "win");

  return {
    numberOfGames: games.length,
    win: calculateResultRates(
      wins.map((game) => game[rivalColour].result),
      LOSING_RESULTS,
    ),
    lose: calculateResultRates(
      losses.map((game) => game[colour].result),
      LOSING_RESULTS,
    ),
  };
}
