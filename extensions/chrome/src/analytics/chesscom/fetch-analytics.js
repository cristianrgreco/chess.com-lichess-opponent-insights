import { fetchFromUpstream, UpstreamError } from "../upstream.js";
import { PLATFORM, playerUrl } from "./utils.js";
import { fetchGames } from "./fetch-games.js";
import { parseGameStats } from "./parse-game-stats.js";
import { parseMoveTimes } from "./parse-move-times.js";
import { parseOpenings } from "./parse-openings.js";
import { parsePerformance } from "./parse-performance.js";
import { parsePuzzleRating } from "./parse-puzzle-rating.js";
import { parseResults } from "./parse-results.js";

export const NUMBER_OF_GAMES = 64;

export async function fetchAnalytics(username, gameType, colour, signal) {
  const stats = await fetchStats(username, signal);
  const { games, gamesBeforeGap } = await fetchGames(NUMBER_OF_GAMES, username, gameType, colour, signal);

  return {
    games: {
      stats: parseGameStats(games, colour),
      results: parseResults(games, colour),
      openings: parseOpenings(games, colour),
      moveTimes: parseMoveTimes(games, colour),
    },
    performance: parsePerformance(stats, games, gameType, colour, gamesBeforeGap),
    latestPuzzleRating: parsePuzzleRating(stats),
  };
}

async function fetchStats(username, signal) {
  const url = `${playerUrl(username)}/stats`;
  try {
    return await (await fetchFromUpstream(PLATFORM, url, { signal })).json();
  } catch (err) {
    if (err instanceof UpstreamError && err.status === 404) {
      console.log(`Continuing without ${url}: ${err.message}`);
      return {};
    }
    throw err;
  }
}
