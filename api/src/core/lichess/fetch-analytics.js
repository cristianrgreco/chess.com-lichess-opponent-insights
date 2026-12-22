import { analyseGames } from "../analyse-games.js";
import { UpstreamError } from "../upstream.js";
import { fetchGames } from "./fetch-games.js";
import { fetchPerformance } from "./fetch-performance.js";
import { fetchRatingHistory } from "./fetch-rating-history.js";
import { ENDING_CODES, parseGame } from "./parse-game.js";
import { parsePerformance } from "./parse-performance.js";
import { parsePuzzleRating } from "./parse-puzzle-rating.js";
import { userUrl } from "./utils.js";

export async function fetchAnalytics(authorisation, username, gameType, colour) {
  const exportedGames = await fetchGames(authorisation, username, gameType, colour);
  const performance = await fetchPerformanceUnlessHidden(authorisation, username, gameType);
  const ratingHistory = await fetchRatingHistoryIfPossible(authorisation, username);

  const startedGames = exportedGames.filter((game) => game.opening).map((game) => parseGame(game, colour));
  const games = analyseGames(startedGames, ENDING_CODES);

  return {
    games,
    performance: parsePerformance(performance, games.results),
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
