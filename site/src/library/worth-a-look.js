import { costOf } from "@/library/patterns.js";
import { findMarks } from "@/storage/saved.js";

const SHOWN = 3;

export function findWorthALook(games, storyOf, viewed = findMarks(games)) {
  const worth = games
    .filter((game) => game.result !== "won" && Number.isInteger(storyOf(game)?.story.turn))
    .toSorted((a, b) => viewed.has(a) - viewed.has(b) || costOf(storyOf(b)) - costOf(storyOf(a)))
    .slice(0, SHOWN);
  return worth.length === SHOWN ? worth : [];
}
