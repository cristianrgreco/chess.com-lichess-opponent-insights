import { analyseGames } from "../analyse-games.js";
import { isOnTilt, NUMBER_OF_GAMES, summariseAccuracy } from "../analytics.js";
import { fetchFromUpstream, timeouts } from "../upstream.js";
import { PLATFORM, playerColour, playerUrl } from "./utils.js";
import { fetchGames } from "./fetch-games.js";
import { ENDING_CODES, parseAccuracy, parseGame } from "./parse-game.js";
import { countRatedGames, parsePerformance } from "./parse-performance.js";
import { parsePuzzleRating } from "./parse-puzzle-rating.js";
import { parseStreak } from "./parse-streak.js";

const UNKNOWN_STATS = {};

export async function fetchAnalytics(username, gameType, colour) {
  const stats = await fetchStats(username);
  const performance = stats[`chess_${gameType}`];
  const numberOfRatedGames = stats === UNKNOWN_STATS ? Infinity : countRatedGames(performance);
  const archived = await fetchGames(NUMBER_OF_GAMES, username, gameType, colour, numberOfRatedGames);
  const games = archived.games.map((game) => parseGame(game, colour));
  const accuracies = archived.gamesInBothColours.map((game) => parseAccuracy(game, playerColour(game, username)));
  const lastPlayed = gameType === "daily" ? undefined : performance?.last?.date;
  const streak = parseStreak(archived, username, lastPlayed);

  return {
    games: { ...analyseGames(games, ENDING_CODES), accuracy: summariseAccuracy(accuracies) },
    performance: {
      ...parsePerformance(performance, games, archived.firstMonth),
      ...streak,
      tilt: isOnTilt(streak, archived.gamesInBothColours[0]?.end_time * 1000),
    },
    latestPuzzleRating: parsePuzzleRating(stats),
  };
}

async function fetchStats(username) {
  const url = `${playerUrl(username)}/stats`;
  try {
    return await (await fetchFromUpstream(PLATFORM, url, { timeoutMs: timeouts.chesscomStatsMs })).json();
  } catch (err) {
    console.log(`Continuing without ${url}: ${err.message}`);
    return UNKNOWN_STATS;
  }
}
