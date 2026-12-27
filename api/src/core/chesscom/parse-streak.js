import { describeStreak, UNKNOWN_STREAK } from "../analytics.js";
import { parseResult } from "./parse-game.js";
import { playerColour } from "./utils.js";

export function parseStreak({ gamesInBothColours, gamesBeforeGap }, username, lastPlayed) {
  const results = gamesInBothColours.map((game) => parseResult(game, playerColour(game, username)).result);
  const [latest] = results;
  const end = results.findIndex((result) => result !== latest);
  const length = end === -1 ? results.length : end;
  const won = latest === "win" ? length : 0;
  const lost = latest === "lose" ? length : 0;

  const isNewestGameMissing = lastPlayed > (gamesInBothColours[0]?.end_time ?? 0);
  return isNewestGameMissing || won + lost >= gamesBeforeGap ? UNKNOWN_STREAK : describeStreak(won, lost);
}
