import { UpstreamError } from "../upstream.js";
import { fetchGames } from "./fetch-games.js";
import { fetchPerformance } from "./fetch-performance.js";
import { fetchRatingHistory } from "./fetch-rating-history.js";
import { parseGameStats } from "./parse-game-stats.js";
import { parseMoveTimes } from "./parse-move-times.js";
import { parseOpenings } from "./parse-openings.js";
import { parsePerformance } from "./parse-performance.js";
import { parsePuzzleRating } from "./parse-puzzle-rating.js";
import { parseResults } from "./parse-results.js";
import { userUrl } from "./utils.js";

export async function fetchAnalytics(authorisation, username, gameType, colour) {
  const allGames = await fetchGames(authorisation, username, gameType, colour);
  const performance = await fetchPerformanceUnlessHidden(authorisation, username, gameType);
  const ratingHistory = await fetchRatingHistoryIfPossible(authorisation, username);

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

async function fetchPerformanceUnlessHidden(authorisation, username, gameType) {
  try {
    return await fetchPerformance(authorisation, username, gameType);
  } catch (err) {
    if (err instanceof UpstreamError && err.status === 404) {
      console.log(`Continuing without ${userUrl(username)}/perf/${gameType}: ${err.message}`);
      return {};
    }
    throw err;
  }
}

async function fetchRatingHistoryIfPossible(authorisation, username) {
  try {
    return await fetchRatingHistory(authorisation, username);
  } catch (err) {
    console.log(`Continuing without ${userUrl(username)}/rating-history: ${err.message}`);
    return [];
  }
}
