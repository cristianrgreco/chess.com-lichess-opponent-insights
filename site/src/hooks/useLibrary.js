import { useCallback, useMemo, useSyncExternalStore } from "react";
import { hasOlder, isReadable, shownGames } from "@/library/lists.js";
import { getLibrary, subscribe } from "@/library/store.js";
import { keyOf } from "@/storage/saved.js";

export function useLibrary() {
  const library = useSyncExternalStore(subscribe, getLibrary);
  const { lists, stories, players, isChecking } = library;
  const games = useMemo(() => shownGames(lists), [lists]);
  const storyOf = useCallback((game) => stories.get(keyOf(game)), [stories]);
  const readable = useMemo(() => games.filter(isReadable), [games]);
  const problems = players.map(([site]) => ({ site, problem: lists[site]?.problem })).filter(({ problem }) => problem);

  return {
    ...library,
    games,
    problems,
    hasOlder: hasOlder(lists),
    isFirstTime: games.length === 0 && isChecking,
    read: readable.filter((game) => stories.has(keyOf(game))).length,
    readable: readable.length,
    storyOf,
  };
}
