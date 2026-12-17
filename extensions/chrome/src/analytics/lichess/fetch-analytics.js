import { fetchGames } from "./fetch-games.js";
import { fetchPerformance } from "./fetch-performance.js";
import { fetchRatingHistory } from "./fetch-rating-history.js";
import { parseGameStats } from "./parse-game-stats.js";
import { parseMoveTimes } from "./parse-move-times.js";
import { parseOpenings } from "./parse-openings.js";
import { parsePerformance } from "./parse-performance.js";
import { parsePuzzleRating } from "./parse-puzzle-rating.js";
import { parseResults } from "./parse-results.js";

export async function fetchAnalytics(username, gameType, colour, signal) {
  const allGames = await fetchGames(username, gameType, colour, signal);
  const performance = await fetchPerformance(username, gameType, signal);
  const ratingHistory = await fetchRatingHistory(username, signal);

  const games = allGames.filter((game) => game.opening);
  const results = parseResults(games, colour);

  return {
    games: {
      stats: parseGameStats(games, colour),
      results,
      openings: parseOpenings(games, colour),
      moveTimes: parseMoveTimes(games, colour),
    },
    performance: parsePerformance(performance, results),
    latestPuzzleRating: parsePuzzleRating(ratingHistory),
  };
}
