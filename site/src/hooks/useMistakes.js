import { useState } from "react";
import { applyFilters } from "@/library/filters.js";
import { isReadable } from "@/library/lists.js";
import { countMistakes, patternOf } from "@/library/patterns.js";

const ENOUGH_READ = 10;

export function useMistakes({ games, storyOf, engineProblem }, { site, speed, pattern }) {
  const [hasShown, setHasShown] = useState(false);
  const lost = applyFilters(games, { site, speed, result: "lost" }, storyOf).filter(isReadable);
  const read = lost.filter(storyOf);
  const fewestRead = hasShown || engineProblem ? 1 : Math.min(lost.length, ENOUGH_READ);
  const isShown = read.length > 0 && read.length >= fewestRead;
  if (isShown && !hasShown) setHasShown(true);

  return {
    hasLost: lost.length > 0,
    isWaiting: !isShown && lost.length > 0 && engineProblem !== "engine",
    mistakes: isShown
      ? countMistakes(
          read.map((game) => patternOf(game, storyOf(game))),
          pattern,
        )
      : [],
    from: read.length,
  };
}
