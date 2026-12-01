import { fetchGames } from "./fetch-games.js";
import { fetchPerformance } from "./fetch-performance.js";
import { fetchRatingHistory } from "./fetch-rating-history.js";
import { parseGameStats } from "./parse-game-stats.js";
import { parseMoveTimes } from "./parse-move-times.js";
import { parseOpenings } from "./parse-openings.js";
import { parsePerformance } from "./parse-performance.js";
import { parsePuzzleRating } from "./parse-puzzle-rating.js";

/**
 * Analytics for a Lichess player's recent rated games of a type, played as a colour.
 *
 * @param authorisation the `Authorization` header to forward to Lichess, e.g. "Bearer lip_..."
 */
export async function fetchAnalytics(authorisation, username, gameType, colour) {
  // Requests must be made one at a time: Lichess allows only one request at a time per client
  const allGames = await fetchGames(authorisation, username, gameType, colour);
  const performance = await fetchPerformance(authorisation, username, gameType);
  const ratingHistory = await fetchRatingHistory(authorisation, username);

  // Games that never started (e.g. a tournament opponent who never moved) have no opening
  const games = allGames.filter((game) => game.opening);

  return {
    games: {
      stats: parseGameStats(games, colour),
      openings: parseOpenings(games, colour),
      moveTimes: parseMoveTimes(games, colour),
    },
    performance: parsePerformance(performance),
    latestPuzzleRating: parsePuzzleRating(ratingHistory),
  };
}
