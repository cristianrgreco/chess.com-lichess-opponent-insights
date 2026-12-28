import { summariseAccuracy } from "../analytics.js";
import { parseAccuracy } from "./parse-game.js";
import { flipColour, playerColour } from "./utils.js";

const GAMES_WANTED = 15;
const FEWEST_OF_EACH_COLOUR = 5;

export async function fetchAccuracy(fetchAnalysedGames, latestGames, username, colour) {
  const known = latestGames.filter((game) => parseAccuracy(game, colour) !== undefined);
  const max = Math.max(GAMES_WANTED - known.length, FEWEST_OF_EACH_COLOUR);
  const hasEnough = known.length >= FEWEST_OF_EACH_COLOUR;
  const more = await fetchAnalysedGames({ max, ...(hasEnough && { color: flipColour(colour) }) });

  const colours = new Set([...known, ...more].map((game) => playerColour(game, username)));
  const missingColour = ["white", "black"].find((aColour) => !colours.has(aColour));
  const older =
    missingColour && more.length === max
      ? await fetchAnalysedGames({ max: FEWEST_OF_EACH_COLOUR, color: missingColour })
      : [];

  const asked = [...older, ...more.slice(0, max - older.length)];
  const accuracies = new Map(
    [...asked, ...known.slice(0, GAMES_WANTED - asked.length)].map((game) => [
      game.id,
      parseAccuracy(game, playerColour(game, username)),
    ]),
  );
  return summariseAccuracy([...accuracies.values()]);
}
