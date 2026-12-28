import { fetchFromUpstream, timeouts } from "../upstream.js";
import { authorisationHeaders, PLATFORM, userUrl } from "./utils.js";

export async function fetchRatingHistory(authorisation, username) {
  const response = await fetchFromUpstream(PLATFORM, `${userUrl(username)}/rating-history`, {
    headers: authorisationHeaders(authorisation),
    timeoutMs: timeouts.lichessStatsMs,
  });
  return response.json();
}
