import { parseNdjson } from "../ndjson.js";
import { fetchFromUpstream, timeouts } from "../upstream.js";
import { authorisationHeaders, LICHESS_API, PLATFORM } from "./utils.js";

// The most games Lichess will return quickly: unauthenticated or larger exports are throttled
export const NUMBER_OF_GAMES = 60;

/**
 * The player's most recent rated games of a type, played as a colour, newest first.
 *
 * @see https://lichess.org/api#tag/Games/operation/apiGamesUser
 */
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
  }
  return games;
}
