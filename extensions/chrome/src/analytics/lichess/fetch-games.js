import { parseNdjson } from "../ndjson.js";
import { fetchFromUpstream, timeouts } from "../upstream.js";
import { LICHESS_API, PLATFORM } from "./utils.js";

export const NUMBER_OF_GAMES = 64;

export async function fetchGames(username, gameType, colour, signal) {
  const params = new URLSearchParams({
    max: NUMBER_OF_GAMES,
    rated: true,
    perfType: gameType,
    color: colour,
    clocks: true,
    accuracy: true,
    opening: true,
  });
  const response = await fetchFromUpstream(
    PLATFORM,
    `${LICHESS_API}/games/user/${encodeURIComponent(username)}?${params}`,
    {
      headers: { Accept: "application/x-ndjson" },
      timeoutMs: timeouts.lichessGameExportMs,
      signal,
    },
  );

  const games = [];
  for await (const game of parseNdjson(response.body)) {
    games.push(game);
    if (games.length === NUMBER_OF_GAMES) {
      break;
    }
  }
  return games;
}
