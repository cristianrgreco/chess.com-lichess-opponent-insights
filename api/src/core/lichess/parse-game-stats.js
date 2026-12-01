import { calculateResultRates } from "../analytics.js";
import { gameResult } from "./utils.js";

const STATUSES = { mate: "mate", resign: "resign", outOfTime: "outoftime" };

/**
 * How the player's wins and losses ended, as fractions of their wins and of their losses.
 */
export function parseGameStats(games, colour) {
  const wins = games.filter((game) => gameResult(game, colour) === "win");
  const losses = games.filter((game) => gameResult(game, colour) === "lose");

  return {
    numberOfGames: games.length,
    win: calculateResultRates(
      wins.map((game) => game.status),
      STATUSES,
    ),
    lose: calculateResultRates(
      losses.map((game) => game.status),
      STATUSES,
    ),
  };
}
