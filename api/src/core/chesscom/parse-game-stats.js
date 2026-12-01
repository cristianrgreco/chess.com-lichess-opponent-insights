import { calculateResultRates } from "../analytics.js";
import { flipColour } from "./utils.js";

// Chess.com records the losing player's result, e.g. a win by mate is "win" vs "checkmated"
const LOSING_RESULTS = { mate: "checkmated", resign: "resigned", outOfTime: "timeout" };

/**
 * How the player's wins and losses ended, as fractions of their wins and of their losses.
 */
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
