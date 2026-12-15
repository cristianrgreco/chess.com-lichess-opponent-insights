import { afterEach, beforeEach } from "vitest";

const USER_AGENT =
  "chess-analytics live tests (+https://github.com/cristianrgreco/chess.com-lichess-opponent-insights)";
const PAGE_ORIGINS = { "api.chess.com": "https://www.chess.com", "lichess.org": "https://lichess.org" };

const fetchFromNode = globalThis.fetch;
export const responses = [];

globalThis.fetch = async (url, options = {}) => {
  const origin = PAGE_ORIGINS[new URL(url).hostname];
  const response = await fetchFromNode(url, {
    ...options,
    headers: { ...options.headers, "User-Agent": USER_AGENT, ...(origin && { Origin: origin }) },
  });
  responses.push({ url: response.url, origin, allowedOrigin: response.headers.get("access-control-allow-origin") });
  return response;
};

beforeEach(() => {
  responses.length = 0;
});

afterEach(() => {
  responses.length = 0;
});
