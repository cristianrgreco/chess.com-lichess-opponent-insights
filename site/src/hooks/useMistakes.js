import { useState } from "react";
import { applyFilters } from "@/library/filters.js";
import { isReadable } from "@/library/lists.js";
import { countMistakes } from "@/library/patterns.js";

const ENOUGH_READ = 10;

export function useMistakes({ games, storyOf, engineProblem }, { site, speed, pattern }) {
  const [hasShown, setHasShown] = useState(false);
  const lost = applyFilters(games, { site, speed, result: "lost" }, storyOf).filter(isReadable);
  const stories = lost.map(storyOf).filter(Boolean);
  const isBroken = engineProblem === "engine";
  const fewestRead = hasShown || isBroken ? 1 : Math.min(lost.length, ENOUGH_READ);
  const isShown = stories.length > 0 && stories.length >= fewestRead;
  if (isShown && !hasShown) setHasShown(true);

  return {
    hasLost: lost.length > 0,
    isWaiting: !isShown && lost.length > 0 && !isBroken,
    mistakes: isShown ? countMistakes(stories, pattern) : [],
    from: stories.length,
  };
}
