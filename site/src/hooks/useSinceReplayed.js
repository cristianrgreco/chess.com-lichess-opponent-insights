import { useMemo, useState } from "react";
import { useLibrary } from "@/hooks/useLibrary.js";
import { findSinceReplayed } from "@/library/since-replayed.js";
import { readPractised } from "@/storage/saved.js";

export function useSinceReplayed(game, analysis) {
  const { games, storyOf } = useLibrary();
  const [practised] = useState(readPractised);
  return useMemo(
    () => (analysis.phase === "complete" ? findSinceReplayed(game, analysis, { games, storyOf, practised }) : null),
    [game, analysis, games, storyOf, practised],
  );
}
