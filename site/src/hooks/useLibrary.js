import { useCallback, useMemo, useSyncExternalStore } from "react";
import { describeBatch } from "@/library/batch.js";
import { hasOlder, isReadable, lateGames, shownGames } from "@/library/lists.js";
import { getLibrary, subscribe } from "@/library/store.js";
import { keyOf } from "@/storage/saved.js";

export function useLibrary() {
  const library = useSyncExternalStore(subscribe, getLibrary);
  const { lists, stories, players, isChecking, asking, areStoriesReady, batch } = library;
  const games = useMemo(() => shownGames(lists), [lists]);
  const storyOf = useCallback((game) => stories.get(keyOf(game)), [stories]);
  const readable = useMemo(() => games.filter(isReadable), [games]);
  const currentBatch = useMemo(() => describeBatch(readable, { stories, batch }), [readable, stories, batch]);
  const problems = players.map(([site]) => ({ site, problem: lists[site]?.problem })).filter(({ problem }) => problem);

  const isMissing = ([site]) => !lists[site]?.games;

  return {
    ...library,
    games,
    problems,
    isLate: players.some(([site]) => lists[site]?.games && !asking.has(site) && lateGames(lists[site]).length > 0),
    hasOlder: hasOlder(lists),
    isFirstTime: players.every(isMissing) && isChecking && areStoriesReady,
    read: readable.filter((game) => stories.has(keyOf(game))).length,
    readable: readable.length,
    batch: currentBatch,
    storyOf,
  };
}
