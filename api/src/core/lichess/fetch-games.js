import { NUMBER_OF_GAMES } from "../analytics.js";
import { parseNdjson } from "../ndjson.js";
import { fetchFromUpstream, timeouts } from "../upstream.js";
import { authorisationHeaders, LICHESS_API, PLATFORM } from "./utils.js";

const NUMBER_OF_ANALYSED_GAMES = 20;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const OLDEST_ANALYSED_GAME_MS = 182 * MS_PER_DAY;

export async function fetchGames(authorisation, username, gameType, colour) {
  const filters = { max: NUMBER_OF_GAMES, perfType: gameType, color: colour, clocks: true, opening: true };
  const games = [];
  for await (const game of await exportGames(authorisation, username, filters, timeouts.lichessGameExportMs)) {
    games.push(game);
    if (games.length === NUMBER_OF_GAMES) {
      break;
    }
  }
  return games;
}

export async function fetchAnalysedGames(authorisation, username, gameType) {
  const filters = {
    max: NUMBER_OF_ANALYSED_GAMES,
    since: Date.now() - OLDEST_ANALYSED_GAME_MS,
    perfType: gameType,
    analysed: true,
    moves: false,
  };
  return Array.fromAsync(await exportGames(authorisation, username, filters, timeouts.lichessAnalysedGamesMs));
}

async function exportGames(authorisation, username, filters, timeoutMs) {
  const params = new URLSearchParams({ ...filters, rated: true, accuracy: true });
  const response = await fetchFromUpstream(
    PLATFORM,
    `${LICHESS_API}/games/user/${encodeURIComponent(username)}?${params}`,
    {
      headers: { ...authorisationHeaders(authorisation), Accept: "application/x-ndjson" },
      timeoutMs,
    },
  );
  return parseNdjson(response.body);
}
