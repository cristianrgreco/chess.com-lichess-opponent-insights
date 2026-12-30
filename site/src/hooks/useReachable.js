import { useEffect, useEffectEvent, useState } from "react";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { engineProblemOf } from "@/engine/download.js";
import { checkKeyOf, isReachable } from "@/library/reachable.js";
import { readChecked, saveChecked } from "@/storage/saved.js";
import { reportError } from "@/usage/usage.js";

const MOST_OFFERED = 4;

export function sortOut(candidates, checked) {
  const firstUnchecked = candidates.findIndex((position) => !checked.has(checkKeyOf(position)));
  const known = firstUnchecked === -1 ? candidates : candidates.slice(0, firstUnchecked);
  const offered = known.filter((position) => checked.get(checkKeyOf(position))).slice(0, MOST_OFFERED);
  const isSettled = known.length === candidates.length || offered.length === MOST_OFFERED;
  return { offered, next: isSettled ? null : candidates[firstUnchecked] };
}

export function useReachable(lists, playing) {
  const [engine] = useState(() => createBrowserEngine({ size: 1 }));
  const [checked, setChecked] = useState(readChecked);
  const [problem, setProblem] = useState(null);
  const sorted = lists.map((candidates) => sortOut(candidates, checked));
  const isPlaying = playing !== null && checked.get(checkKeyOf(playing)) === true;
  const next = isPlaying || problem ? null : (sorted.find((list) => list.next)?.next ?? null);

  const nextKey = next && checkKeyOf(next);
  const checkNext = useEffectEvent(() => isReachable(next, engine));

  useEffect(() => {
    if (!nextKey) return undefined;
    let isWanted = true;
    checkNext().then(
      (isPossible) => {
        if (!isWanted) return;
        saveChecked(nextKey, isPossible);
        setChecked(readChecked());
      },
      (err) => {
        if (!isWanted) return;
        console.error("Couldn't check a position", err);
        reportError(err);
        setProblem(engineProblemOf(err));
      },
    );
    return () => {
      isWanted = false;
      engine.stop();
    };
  }, [nextKey, engine]);

  return {
    sorted,
    problem,
    isPossible: (position) => checked.get(checkKeyOf(position)) ?? null,
    tryAgain: () => setProblem(null),
  };
}
