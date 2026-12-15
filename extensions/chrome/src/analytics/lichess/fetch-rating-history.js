import { fetchFromUpstream } from "../upstream.js";
import { PLATFORM, userUrl } from "./utils.js";

export async function fetchRatingHistory(username, signal) {
  const response = await fetchFromUpstream(PLATFORM, `${userUrl(username)}/rating-history`, { signal });
  return response.json();
}
