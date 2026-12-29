import { useCallback, useMemo, useSyncExternalStore } from "react";
import { describeBatch } from "@/library/batch.js";
import { hasOlder, isReadable, lateGames, shownGames } from "@/library/lists.js";
import { getLibrary, subscribe } from "@/library/store.js";
import { keyOf } from "@/storage/saved.js";

export function useLibrary() {
  const library = useSyncExternalStore(subscribe, getLibrary);
  const { lists, stories, players, isChecking, areStoriesReady, batch } = library;
  const games = useMemo(() => shownGames(lists), [lists]);
  const storyOf = useCallback((game) => stories.get(keyOf(game)), [stories]);
  const readable = useMemo(() => games.filter(isReadable), [games]);
  const currentBatch = useMemo(() => describeBatch(readable, { stories, batch }), [readable, stories, batch]);
  const problems = players.map(([site]) => ({ site, problem: lists[site]?.problem })).filter(({ problem }) => problem);

  const hasAnswered = ([site]) => Boolean(lists[site]?.games) && !lists[site].problem;
  const isWaiting = ([site]) => !lists[site]?.games && !(lists[site]?.problem && games.length > 0);

  return {
    ...library,
    games,
    problems,
    oldestLate: players
      .filter(hasAnswered)
      .flatMap(([site]) => lateGames(lists[site]))
      .toSorted((a, b) => a.playedAt - b.playedAt)[0],
    hasOlder: hasOlder(lists),
    isFirstTime: players.every(isWaiting) && isChecking && areStoriesReady,
    read: readable.filter((game) => stories.has(keyOf(game))).length,
    readable: readable.length,
    batch: currentBatch,
    storyOf,
  };
}
