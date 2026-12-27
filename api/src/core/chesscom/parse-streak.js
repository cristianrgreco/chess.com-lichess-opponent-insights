import { describeStreak } from "../analytics.js";
import { parseResult } from "./parse-game.js";
import { playerColour } from "./utils.js";

export function parseStreak({ gamesInBothColours, gamesBeforeGap }, username, lastPlayed) {
  const results = gamesInBothColours.map((game) => parseResult(game, playerColour(game, username)).result);
  const isNewestGameMissing = lastPlayed > (gamesInBothColours[0]?.end_time ?? 0);
  return describeStreak(results, isNewestGameMissing ? 0 : gamesBeforeGap);
}
