import { analyseGames } from "../analyse-games.js";
import { NUMBER_OF_GAMES, summariseAccuracy } from "../analytics.js";
import { fetchFromUpstream, timeouts } from "../upstream.js";
import { PLATFORM, playerUrl } from "./utils.js";
import { fetchGames } from "./fetch-games.js";
import { ENDING_CODES, parseGame } from "./parse-game.js";
import { parsePerformance } from "./parse-performance.js";
import { parsePuzzleRating } from "./parse-puzzle-rating.js";

export async function fetchAnalytics(username, gameType, colour) {
  const stats = await fetchStats(username);
  const archived = await fetchGames(NUMBER_OF_GAMES, username, gameType, colour);
  const games = archived.games.map((game) => parseGame(game, colour));

  return {
    games: { ...analyseGames(games, ENDING_CODES), accuracy: summariseAccuracy(archived.accuracies) },
    performance: parsePerformance(stats[`chess_${gameType}`], games, archived.gamesBeforeGap),
    latestPuzzleRating: parsePuzzleRating(stats),
  };
}

async function fetchStats(username) {
  const url = `${playerUrl(username)}/stats`;
  try {
    return await (await fetchFromUpstream(PLATFORM, url, { timeoutMs: timeouts.chesscomStatsMs })).json();
  } catch (err) {
    console.log(`Continuing without ${url}: ${err.message}`);
    return {};
  }
}
