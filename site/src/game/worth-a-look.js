import { costOf } from "@/game/patterns.js";
import { findViewed } from "@/games/saved.js";

const SHOWN = 4;

export function findWorthALook(games, storyOf, viewed = findViewed(games)) {
  const worth = games
    .filter((game) => game.result !== "won" && Number.isInteger(storyOf(game)?.story.turn))
    .toSorted((a, b) => viewed.has(a) - viewed.has(b) || costOf(storyOf(b)) - costOf(storyOf(a)))
    .slice(0, SHOWN);
  return worth.length === SHOWN ? worth : [];
}
