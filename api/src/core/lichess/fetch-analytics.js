import { analyseGames } from "../analyse-games.js";
import { summariseAccuracy } from "../analytics.js";
import { shouldStopAsking, UpstreamError } from "../upstream.js";
import { ANALYSED_GAMES_WANTED, fetchGames, fetchMoreAnalysedGames } from "./fetch-games.js";
import { fetchPerformance } from "./fetch-performance.js";
import { fetchRatingHistory } from "./fetch-rating-history.js";
import { ENDING_CODES, parseAccuracy, parseGame } from "./parse-game.js";
import { parsePerformance } from "./parse-performance.js";
import { parsePuzzleRating } from "./parse-puzzle-rating.js";
import { playerColour, userUrl } from "./utils.js";

export async function fetchAnalytics(authorisation, username, gameType, colour) {
  const exportedGames = await fetchGames(authorisation, username, gameType, colour);
  const analysedGames = exportedGames.filter((game) => parseAccuracy(game, colour) !== undefined);

  const fetchIfPossible = askUntilRefused();
  const performance = await fetchIfPossible(`${userUrl(username)}/perf/${gameType}`, {}, () =>
    fetchPerformance(authorisation, username, gameType),
  );
  const ratingHistory = await fetchIfPossible(`${userUrl(username)}/rating-history`, [], () =>
    fetchRatingHistory(authorisation, username),
  );
  const moreAnalysedGames = await fetchIfPossible(`${userUrl(username)}'s analysed games`, [], () =>
    fetchMoreAnalysedGames(authorisation, username, gameType, colour, analysedGames.length),
  );

  const startedGames = exportedGames.filter((game) => game.opening).map((game) => parseGame(game, colour));
  const games = analyseGames(startedGames, ENDING_CODES);
  const latestAnalysedGames = analysedGames.slice(0, ANALYSED_GAMES_WANTED - moreAnalysedGames.length);
  const accuracies = new Map([
    ...latestAnalysedGames.map((game) => [game.id, parseAccuracy(game, colour)]),
    ...moreAnalysedGames.map((game) => [game.id, parseAccuracy(game, playerColour(game, username))]),
  ]);

  return {
    games: { ...games, accuracy: summariseAccuracy(Array.from(accuracies.values())) },
    performance: parsePerformance(performance, games.results),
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
