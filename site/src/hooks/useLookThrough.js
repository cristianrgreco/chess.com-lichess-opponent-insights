import { useEffect, useRef, useState } from "react";
import { analyseGame } from "@insights/analysis.js";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { createRememberingEngine } from "@/engine/remembering-engine.js";
import { keyOf, readAnalysis, readStory, saveAnswers, saveStory } from "@/games/saved.js";

export function useLookThrough(games) {
  const [stories, setStories] = useState(() => new Map());
  const [isReady, setIsReady] = useState(false);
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
      if (!isCurrent) return;
      setStories((known) => new Map([...saved.filter(([, story]) => story), ...known]));
      setIsReady(true);
    });
    return () => {
      isCurrent = false;
    };
  }, [games]);

  useEffect(
    () => () => {
      engine.current?.stop();
      engine.current = null;
    },
    [],
  );

  const unread = games.filter((game) => !stories.has(keyOf(game)));

  async function start() {
    const mine = createBrowserEngine();
    engine.current = mine;
    const isRunning = () => engine.current === mine;
    try {
      for (const [read, game] of unread.entries()) {
        setProgress({ read, total: unread.length });
        const remembering = createRememberingEngine(mine);
        const story = (await readAnalysis(game)) ?? (await analyseGame(game, remembering, { onlyTheStory: true }));
        if (!isRunning()) return;
        await Promise.all([saveStory(game, story), saveAnswers(game, remembering.answers)]);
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

  return { isReady, stories, unread: unread.length, progress, start, stop };
}
