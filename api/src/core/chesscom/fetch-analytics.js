import { fetchFromUpstream } from "../upstream.js";
import { PLATFORM, playerUrl } from "./utils.js";
import { fetchGames } from "./fetch-games.js";
import { parseGameStats } from "./parse-game-stats.js";
import { parseMoveTimes } from "./parse-move-times.js";
import { parseOpenings } from "./parse-openings.js";
import { parsePerformance } from "./parse-performance.js";
import { parsePuzzleRating } from "./parse-puzzle-rating.js";

export const NUMBER_OF_GAMES = 60;

/**
 * Analytics for a Chess.com player's recent games of a type, played as a colour. Requests are made one
 * at a time, as Chess.com rate limits parallel requests.
 */
export async function fetchAnalytics(username, gameType, colour) {
  const stats = await (await fetchFromUpstream(PLATFORM, `${playerUrl(username)}/stats`)).json();
  const games = await fetchGames(NUMBER_OF_GAMES, username, gameType, colour);

  return {
    games: {
      stats: parseGameStats(games, colour),
      openings: parseOpenings(games, colour),
      moveTimes: parseMoveTimes(games, colour),
    },
    performance: parsePerformance(stats, games, gameType, colour),
    latestPuzzleRating: parsePuzzleRating(stats),
  };
}
