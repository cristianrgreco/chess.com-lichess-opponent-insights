import { NUMBER_OF_GAMES } from "../analytics.js";
import { parseNdjson } from "../ndjson.js";
import { fetchFromUpstream, timeouts } from "../upstream.js";
import { authorisationHeaders, LICHESS_API, PLATFORM } from "./utils.js";

export async function fetchGames(authorisation, username, gameType, colour) {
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
      headers: { ...authorisationHeaders(authorisation), Accept: "application/x-ndjson" },
      timeoutMs: timeouts.lichessGameExportMs,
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
