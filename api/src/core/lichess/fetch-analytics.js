import { analyseGames } from "../analyse-games.js";
import { isOnTilt, UNKNOWN_STREAK } from "../analytics.js";
import { shouldStopAsking, UpstreamError } from "../upstream.js";
import { fetchAccuracy } from "./fetch-accuracy.js";
import { fetchAnalysedGames, fetchGames } from "./fetch-games.js";
import { fetchPerformance } from "./fetch-performance.js";
import { fetchRatingHistory } from "./fetch-rating-history.js";
import { fetchStreak } from "./fetch-streak.js";
import { ENDING_CODES, didBothMove, parseGame } from "./parse-game.js";
import { parsePerformance } from "./parse-performance.js";
import { parsePuzzleRating } from "./parse-puzzle-rating.js";
import { userUrl } from "./utils.js";

export async function fetchAnalytics(authorisation, username, gameType, colour) {
  const latestGames = await fetchGames(authorisation, username, gameType, colour);

  const fetchIfPossible = askUntilRefused();
  const performance = await fetchIfPossible(`${userUrl(username)}/perf/${gameType}`, {}, () =>
    fetchPerformance(authorisation, username, gameType),
  );
  const ratingHistory = await fetchIfPossible(`${userUrl(username)}/rating-history`, [], () =>
    fetchRatingHistory(authorisation, username),
  );
  const lastPlayed = performance.stat?.playStreak?.lastDate;
  const streak = await fetchIfPossible(`${userUrl(username)}'s streak`, UNKNOWN_STREAK, () =>
    fetchStreak(authorisation, username, gameType, { lastPlayed, latestGames, colour }),
  );
  const fetchAnalysedGamesIfPossible = (filters) =>
    fetchIfPossible(`${userUrl(username)}'s analysed games`, [], () =>
      fetchAnalysedGames(authorisation, username, gameType, filters),
    );
  const accuracy = await fetchAccuracy(fetchAnalysedGamesIfPossible, latestGames, username, colour);

  const games = latestGames.filter(didBothMove).map((game) => parseGame(game, colour));
  return {
    games: { ...analyseGames(games, ENDING_CODES), accuracy },
    performance: { ...parsePerformance(performance), ...streak, tilt: isOnTilt(streak, Date.parse(lastPlayed)) },
    latestPuzzleRating: parsePuzzleRating(ratingHistory),
  };
}

function askUntilRefused() {
  let isRefused = false;
  return async function fetchIfPossible(name, fallback, request) {
    if (isRefused) {
      return fallback;
    }
    try {
      return await request();
    } catch (err) {
      if (err instanceof UpstreamError && err.status === 401) {
        throw err;
      }
      console.log(`Continuing without ${name}: ${err.message}`);
      isRefused = shouldStopAsking(err);
      return fallback;
    }
  };
}
