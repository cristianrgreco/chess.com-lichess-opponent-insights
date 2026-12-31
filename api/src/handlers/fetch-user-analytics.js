import { fetchAnalytics as fetchChesscomAnalytics } from "../core/chesscom/fetch-analytics.js";
import { fetchAnalytics as fetchLichessAnalytics } from "../core/lichess/fetch-analytics.js";
import { ratingBand } from "../core/rating-band.js";
import { isTimeout, UpstreamError, withDeadline } from "../core/upstream.js";
import { recordLookup } from "./lookup-metrics.js";
import { errorResponse, response, withResponseLog } from "./responses.js";
import { getHeader, isUsername, trimmed } from "./validation.js";

const GAME_TYPES = {
  lichess: ["ultraBullet", "bullet", "blitz", "rapid", "classical", "correspondence"],
  chesscom: ["bullet", "blitz", "rapid", "daily"],
};
const COLOURS = ["white", "black"];
const REUSABLE_FOR_SECONDS = 30;
const REUSABLE_BY_THE_BROWSER = { "Cache-Control": `private, max-age=${REUSABLE_FOR_SECONDS}` };

export const fetchUserAnalytics = withResponseLog(async function fetchUserAnalytics(event) {
  const params = event.queryStringParameters ?? {};
  console.log(`Request received: ${JSON.stringify(params)}`);

  const platform = params.platform;
  const username = trimmed(params.username);
  const { gameType, colour } = params;

  if (!Object.hasOwn(GAME_TYPES, platform)) {
    return errorResponse(400, `platform must be one of: ${Object.keys(GAME_TYPES).join(", ")}`);
  }
  if (!isUsername(username)) {
    return errorResponse(400, "username is invalid");
  }
  if (!GAME_TYPES[platform].includes(gameType)) {
    return errorResponse(400, `gameType must be one of: ${GAME_TYPES[platform].join(", ")}`);
  }
  if (!COLOURS.includes(colour)) {
    return errorResponse(400, `colour must be one of: ${COLOURS.join(", ")}`);
  }

  try {
    if (platform === "lichess") {
      const authorisation = getHeader(event, "Authorization");
      if (!authorisation) {
        return errorResponse(401, "A Lichess access token is required");
      }
      return await analyticsResponse(() => fetchLichessAnalytics(authorisation, username, gameType, colour));
    } else {
      return await analyticsResponse(() => fetchChesscomAnalytics(username, gameType, colour));
    }
  } catch (err) {
    return upstreamErrorResponse(err);
  }
}, recordAnswer);

function recordAnswer({ queryStringParameters }, answer) {
  recordLookup(queryStringParameters ?? {}, answer);
}

async function analyticsResponse(fetchAnalytics) {
  const analytics = await withDeadline(fetchAnalytics);
  console.log(`Opponent rating: ${ratingBand(analytics.performance)}`);
  return response(200, analytics, REUSABLE_BY_THE_BROWSER);
}

function upstreamErrorResponse(err) {
  if (isTimeout(err)) {
    return errorResponse(504, `${err.platform ?? "The chess platform"} took too long to respond, try again later`);
  }
  if (!(err instanceof UpstreamError)) {
    console.error("Failed to fetch user analytics", err);
    return errorResponse(502, "Failed to fetch user analytics");
  }

  switch (err.status) {
    case 401:
      return errorResponse(401, `${err.platform} rejected the access token`);
    case 404:
    case 410:
      return errorResponse(404, "User not found");
    case 429:
      return errorResponse(429, `Rate limited by ${err.platform}, try again later`);
    default:
      return errorResponse(502, `${err.platform} responded with status ${err.status}`);
  }
}
