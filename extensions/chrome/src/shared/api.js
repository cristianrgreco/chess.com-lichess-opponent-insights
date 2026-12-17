import { fetchAnalytics as fetchChesscomAnalytics } from "@/analytics/chesscom/fetch-analytics.js";
import { fetchAnalytics as fetchLichessAnalytics } from "@/analytics/lichess/fetch-analytics.js";
import { withDeadline } from "@/analytics/upstream.js";

const USERNAME_PATTERN = /^[A-Za-z0-9_-]{1,50}$/;
const FETCH_ANALYTICS = { chesscom: fetchChesscomAnalytics, lichess: fetchLichessAnalytics };

export async function fetchUserAnalytics(platform, opponent, opponentColour, gameType, signal) {
  if (!USERNAME_PATTERN.test(opponent)) {
    throw new Error(`${opponent} isn't a ${platform} username`);
  }
  return FETCH_ANALYTICS[platform](opponent, gameType, opponentColour, withDeadline(signal));
}
