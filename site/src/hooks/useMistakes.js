import { useState } from "react";
import { applyFilters } from "@/library/filters.js";
import { isReadable } from "@/library/lists.js";
import { countMistakes } from "@/library/patterns.js";

const FEWEST_LOST = 3;
const ENOUGH_READ = 10;

export function useMistakes({ games, storyOf, engineProblem }, { site, speed, pattern }) {
  const [hasShown, setHasShown] = useState(false);
  const lost = applyFilters(games, { site, speed, result: "lost" }, storyOf).filter(isReadable);
  const stories = lost.map(storyOf).filter(Boolean);
  const hasLostEnough = applyFilters(games, { result: "lost" }, storyOf).filter(isReadable).length >= FEWEST_LOST;
  const fewestRead = hasShown || !hasLostEnough ? 1 : Math.min(lost.length, ENOUGH_READ);
  const isShown = (hasLostEnough || Boolean(pattern)) && stories.length > 0 && stories.length >= fewestRead;
  if (isShown && !hasShown) setHasShown(true);

  return {
    hasLost: lost.length > 0,
    isWaiting: !isShown && hasLostEnough && lost.length > 0 && engineProblem !== "engine",
    mistakes: isShown ? countMistakes(stories, pattern) : [],
    from: stories.length,
  };
}
