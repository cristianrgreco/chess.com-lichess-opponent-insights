import { fetchFromUpstream } from "../upstream.js";
import { authorisationHeaders, PLATFORM, userUrl } from "./utils.js";

/**
 * @see https://lichess.org/api#tag/Users/operation/apiUserPerf
 */
export async function fetchPerformance(authorisation, username, gameType) {
  const response = await fetchFromUpstream(PLATFORM, `${userUrl(username)}/perf/${encodeURIComponent(gameType)}`, {
    headers: authorisationHeaders(authorisation),
  });
  return response.json();
}
