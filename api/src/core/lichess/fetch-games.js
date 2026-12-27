import { NUMBER_OF_GAMES } from "../analytics.js";
import { parseNdjson } from "../ndjson.js";
import { fetchFromUpstream, timeouts } from "../upstream.js";
import { authorisationHeaders, flipColour, LICHESS_API, PLATFORM } from "./utils.js";

export const ANALYSED_GAMES_WANTED = 15;

const FEWEST_WANTED_OF_EACH_COLOUR = 5;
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

export async function fetchMoreAnalysedGames(authorisation, username, gameType, colour, numberKnown) {
  const filters = {
    max: Math.max(ANALYSED_GAMES_WANTED - numberKnown, FEWEST_WANTED_OF_EACH_COLOUR),
    ...(numberKnown >= FEWEST_WANTED_OF_EACH_COLOUR && { color: flipColour(colour) }),
    since: Date.now() - OLDEST_ANALYSED_GAME_MS,
    perfType: gameType,
    analysed: true,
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
