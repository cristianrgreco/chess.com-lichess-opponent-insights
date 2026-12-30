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
  const isWaiting = ([site]) => !lists[site]?.games && !lists[site]?.problem;
  const hasGames = ([site]) => lists[site]?.games?.length > 0;
  const isWaitingForAList = players.some(isWaiting) && !players.some(hasGames);

  return {
    ...library,
    games,
    problems,
    late: players.filter(hasAnswered).flatMap(([site]) => lateGames(lists[site])),
    hasOlder: hasOlder(lists),
    isFirstTime: (games.length === 0 || isWaitingForAList) && isChecking && areStoriesReady,
    read: readable.filter((game) => stories.has(keyOf(game))).length,
    readable: readable.length,
    batch: currentBatch,
    storyOf,
  };
}
