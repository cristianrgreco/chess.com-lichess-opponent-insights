import { ENOUGH_GAMES, NUMBER_OF_GAMES } from "../analytics.js";
import { parseNdjson } from "../ndjson.js";
import { fetchFromUpstream, timeouts } from "../upstream.js";
import { authorisationHeaders, LICHESS_API, PLATFORM } from "./utils.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const OLDEST_ANALYSED_GAME_MS = 182 * MS_PER_DAY;

export async function fetchGames(authorisation, username, gameType, colour) {
  const filters = {
    max: NUMBER_OF_GAMES,
    perfType: gameType,
    color: colour,
    rated: true,
    clocks: true,
    accuracy: true,
    opening: true,
    pgnInJson: true,
  };
  const started = Date.now();
  const games = [];
  const settling = new AbortController();
  let gamesNeeded = NUMBER_OF_GAMES;
  const timer = setTimeout(() => {
    gamesNeeded = ENOUGH_GAMES;
    if (games.length >= gamesNeeded) {
      settling.abort();
    }
  }, timeouts.lichessSettleMs);

  let isCut = false;
  try {
    const { lichessGameExportMs } = timeouts;
    for await (const game of await exportGames(
      authorisation,
      username,
      filters,
      lichessGameExportMs,
      settling.signal,
    )) {
      games.push(game);
      if (games.length >= gamesNeeded) {
        isCut = games.length < NUMBER_OF_GAMES;
        break;
      }
    }
  } catch (err) {
    if (games.length < ENOUGH_GAMES) {
      if (err.name === "TimeoutError") {
        console.log(`Gave up with ${games.length} games after ${Date.now() - started} ms`);
      }
      throw err;
    }
    isCut = true;
  } finally {
    clearTimeout(timer);
  }

  if (isCut) {
    console.log(`Settled for ${games.length} games after ${Date.now() - started} ms`);
  }
  return games;
}

export async function fetchAnalysedGames(authorisation, username, gameType, { max, color }) {
  const filters = {
    max,
    ...(color && { color }),
    since: Date.now() - OLDEST_ANALYSED_GAME_MS,
    perfType: gameType,
    rated: true,
    analysed: true,
    accuracy: true,
    moves: false,
  };
  const games = [];
  try {
    for await (const game of await exportGames(authorisation, username, filters, timeouts.lichessAnalysedGamesMs)) {
      games.push(game);
    }
  } catch (err) {
    if (games.length === 0) {
      throw err;
    }
    console.log(`Continuing with ${games.length} of ${username}'s analysed games: ${err.message}`);
  }
  return games;
}

export async function exportGames(authorisation, username, filters, timeoutMs, signal) {
  const response = await fetchFromUpstream(
    PLATFORM,
    `${LICHESS_API}/games/user/${encodeURIComponent(username)}?${new URLSearchParams(filters)}`,
    {
      headers: { ...authorisationHeaders(authorisation), Accept: "application/x-ndjson" },
      timeoutMs,
      signal,
    },
  );
  return parseNdjson(response.body);
}
