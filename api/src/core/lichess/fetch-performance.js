import { fetchFromUpstream } from "../upstream.js";
import { authorisationHeaders, PLATFORM, userUrl } from "./utils.js";

export async function fetchPerformance(authorisation, username, gameType) {
  const response = await fetchFromUpstream(PLATFORM, `${userUrl(username)}/perf/${encodeURIComponent(gameType)}`, {
    headers: authorisationHeaders(authorisation),
  });
  return response.json();
}
