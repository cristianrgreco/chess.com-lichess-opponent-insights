import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { analyseGame } from "@insights/analysis.js";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { createRememberingEngine } from "@/engine/remembering-engine.js";
import { holdReading } from "@/library/background-reading.js";
import { readExampleAnswers } from "@/library/example-answers.js";
import { readAnalysis, readAnswers, saveAnalysis } from "@/storage/saved.js";
import { countUse, reportAnalysis, reportError } from "@/usage/usage.js";

const isShowing = () => document.visibilityState === "visible";
function subscribeToShowing(onChange) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

const hasStory = ({ phase }) => phase !== "reading";

export function useAnalysis(game, { startsWithHook, focus = null, isExample = false }) {
  const [state, setState] = useState({ phase: "reading", read: 0, chances: [] });
  const isVisible = useSyncExternalStore(subscribeToShowing, isShowing);
  const answers = useRef(null);
  const isFinished = useRef(false);

  useEffect(() => {
    if (!isVisible || isFinished.current) return undefined;
    const engine = createBrowserEngine();
    const moves = game.moves.length;
    const release = holdReading();
    let isCurrent = true;
    let countLeaving = () => {};
    const update = (next) => isCurrent && setState((shown) => (hasStory(shown) && !hasStory(next) ? shown : next));
    function finish(last) {
      isFinished.current = true;
      update(last);
    }

    async function analyse() {
      const saved = await readAnalysis(game);
      if (saved) return isCurrent && finish(saved);
      const readKnown = isExample ? readExampleAnswers : readAnswers;
      const known = answers.current ?? (await readKnown(game));
      const remembering = createRememberingEngine(engine, known);
      if (!isCurrent) return;
      answers.current = remembering.answers;
      const started = performance.now();
      const elapsed = () => Math.round(performance.now() - started);
      let storyMs = null;
      function onUpdate(next) {
        if (hasStory(next)) storyMs ??= elapsed();
        update(next);
      }
      if (!known) {
        countLeaving = () => reportAnalysis({ moves, storyMs, leftMs: elapsed() });
      }
      const analysis = await analyseGame(game, remembering, { onUpdate, startsWithHook, focus });
      if (!isCurrent) return;
      if (!known) reportAnalysis({ moves, ms: elapsed(), storyMs });
      finish(analysis);
      await saveAnalysis(game, analysis);
    }
    analyse()
      .catch((err) => {
        if (!isCurrent) return;
        console.error("Couldn't analyse the game", err);
        reportAnalysis({ moves });
        reportError(err);
        countUse("problem_engine");
        finish({ phase: "failed" });
      })
      .finally(() => {
        engine.stop();
        release();
      });

    return () => {
      if (!isFinished.current) countLeaving();
      isCurrent = false;
      engine.stop();
      release();
    };
  }, [game, startsWithHook, focus, isExample, isVisible]);

  return state;
}
