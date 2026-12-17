import { fetchFromUpstream } from "../upstream.js";
import { PLATFORM, userUrl } from "./utils.js";

export async function fetchPerformance(username, gameType, signal) {
  const response = await fetchFromUpstream(PLATFORM, `${userUrl(username)}/perf/${encodeURIComponent(gameType)}`, {
    signal,
  });
  return response.json();
}
