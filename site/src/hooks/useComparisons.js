import { useMemo, useState } from "react";
import { compareWithLevel } from "@/library/level.js";
import { isReadable } from "@/library/lists.js";

const ENOUGH_READ = 25;

export function useComparisons({ storyOf, engineProblem }, games, { site, speed, fact }) {
  const readable = games.filter(isReadable);
  const hasReadEnough = readable.filter(storyOf).length >= Math.min(readable.length, ENOUGH_READ);
  const gamesChosen = `${site} ${speed}`;
  const [readFor, setReadFor] = useState(null);
  if (hasReadEnough && readFor !== gamesChosen) setReadFor(gamesChosen);
  const isRead = hasReadEnough || readFor === gamesChosen || Boolean(engineProblem);
  const [isLate] = useState(!isRead);

  return useMemo(
    () => compareWithLevel(games, { storyOf, isRead, isLate, chosen: fact }),
    [games, storyOf, isRead, isLate, fact],
  );
}
