import { useMemo, useSyncExternalStore } from "react";
import { getLibrary, horizonOf, isReadable, shownGames, subscribe } from "@/library/library.js";
import { keyOf } from "@/storage/saved.js";

export function useLibrary() {
  const library = useSyncExternalStore(subscribe, getLibrary);
  const { lists, stories, players, isChecking } = library;
  const games = useMemo(() => shownGames(lists), [lists]);
  const readable = useMemo(() => games.filter(isReadable), [games]);
  const problems = players.map(([site]) => ({ site, problem: lists[site]?.problem })).filter(({ problem }) => problem);

  return {
    ...library,
    games,
    problems,
    hasOlder: horizonOf(lists) > -Infinity,
    isFirstTime: games.length === 0 && isChecking,
    read: readable.filter((game) => stories.has(keyOf(game))).length,
    readable: readable.length,
    storyOf: (game) => stories.get(keyOf(game)),
  };
}
