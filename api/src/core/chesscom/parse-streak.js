import { describeStreak } from "../analytics.js";
import { parseResult } from "./parse-game.js";
import { playerColour } from "./utils.js";

export function parseStreak({ gamesInBothColours, gamesBeforeGap }, username, lastPlayed) {
  const games = gamesInBothColours.map((game) => ({
    result: parseResult(game, playerColour(game, username)).result,
    endedAt: game.end_time * 1000,
  }));
  const isNewestGameMissing = lastPlayed > (gamesInBothColours[0]?.end_time ?? 0);
  return describeStreak(games, isNewestGameMissing ? 0 : gamesBeforeGap);
}
