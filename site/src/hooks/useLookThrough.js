import { useEffect, useRef, useState } from "react";
import { analyseGame } from "@insights/analysis.js";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { keyOf, readAnalysis, readStory, saveStory } from "@/games/saved.js";

export function useLookThrough(games) {
  const [stories, setStories] = useState(() => new Map());
  const [progress, setProgress] = useState(null);
  const engine = useRef(null);

  const stop = () => {
    engine.current?.stop();
    engine.current = null;
    setProgress(null);
  };

  useEffect(() => {
    let isCurrent = true;
    Promise.all(games.map(async (game) => [keyOf(game), await readStory(game)])).then((saved) => {
      if (isCurrent) setStories((known) => new Map([...saved.filter(([, story]) => story), ...known]));
    });
    return () => {
      isCurrent = false;
      engine.current?.stop();
      engine.current = null;
    };
  }, [games]);

  const unread = games.filter((game) => !stories.has(keyOf(game)));

  async function start() {
    const mine = createBrowserEngine();
    engine.current = mine;
    const isRunning = () => engine.current === mine;
    try {
      for (const [read, game] of unread.entries()) {
        setProgress({ read, total: unread.length });
        const story = (await readAnalysis(game)) ?? (await analyseGame(game, mine, { onlyTheStory: true }));
        if (!isRunning()) return;
        await saveStory(game, story);
        setStories((known) => new Map(known).set(keyOf(game), story));
      }
    } catch (err) {
      if (!isRunning()) return;
      console.error("Couldn't look through the games", err);
      setProgress({ hasFailed: true });
      mine.stop();
      return;
    }
    if (isRunning()) stop();
  }

  return { stories, unread: unread.length, progress, start, stop };
}
