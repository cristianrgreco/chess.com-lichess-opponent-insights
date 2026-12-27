import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { isAboutOneMove } from "@insights/hook.js";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { engineProblemOf } from "@/engine/download.js";
import { createRememberingEngine } from "@/engine/remembering-engine.js";
import { openingMoment } from "@/game/moments.js";
import { analyse, analysisOf, hasStory, recall } from "@/library/analyses.js";
import { holdReading } from "@/library/background-reading.js";
import { readExampleAnswers } from "@/library/example-answers.js";
import { isListed } from "@/library/lists.js";
import { getLibrary } from "@/library/store.js";
import { readAnswers } from "@/storage/saved.js";
import { countUse, reportAnalysis, reportError } from "@/usage/usage.js";

const RECALLING = { phase: "recalling" };
const READING = { phase: "reading", read: 0, chances: [] };

const isShowing = () => document.visibilityState === "visible";
function subscribeToShowing(onChange) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

function hasCardsMove(analysis, { startsWithHook, focus }) {
  if (focus !== null) return analysis.moments.some(({ ply }) => ply === focus);
  return !startsWithHook || !isAboutOneMove(analysis.hook) || openingMoment(analysis) !== null;
}

function findOpening(game, card) {
  const known = analysisOf(game);
  if (known && hasCardsMove(known, card)) return known;
  return isListed(getLibrary().lists, game) ? READING : RECALLING;
}

function follow(shown, next) {
  if (next.phase === "failed" && hasStory(shown)) return { ...shown, phase: "interrupted" };
  if (next === READING) return shown.phase === "recalling" ? next : shown;
  return hasStory(shown) && !hasStory(next) ? shown : next;
}

export function useAnalysis(game, { startsWithHook, focus = null, isExample = false }) {
  const [state, setState] = useState(() => findOpening(game, { startsWithHook, focus }));
  const [needsStockfish, setNeedsStockfish] = useState(!isExample);
  const isVisible = useSyncExternalStore(subscribeToShowing, isShowing);
  const answers = useRef(null);
  const isFinished = useRef(state.phase === "complete");

  useEffect(() => {
    if (!isVisible || isFinished.current) return undefined;
    const engine = createBrowserEngine();
    const moves = game.moves.length;
    const release = holdReading();
    const controller = new AbortController();
    const { signal } = controller;
    let countLeaving = () => {};
    const update = (next) => !signal.aborted && setState((shown) => follow(shown, next));
    function finish(last) {
      isFinished.current = true;
      update(last);
    }

    async function read() {
      const card = { startsWithHook, focus };
      const readKnown = isExample ? readExampleAnswers : readAnswers;
      const readingKnown = answers.current ?? readKnown(game);
      const recalled = await recall(game);
      if (signal.aborted) return;
      const kept = recalled && hasCardsMove(recalled, card) ? recalled : null;
      if (kept?.phase === "complete") return finish(kept);
      update(kept ?? READING);
      const known = await readingKnown;
      if (signal.aborted) return;
      if (!known) setNeedsStockfish(true);
      const remembering = createRememberingEngine(engine, known);
      answers.current = remembering.answers;
      const isNew = !recalled && !known;
      const started = performance.now();
      const elapsed = () => Math.round(performance.now() - started);
      let storyMs = null;
      function onUpdate(next) {
        if (hasStory(next)) storyMs ??= elapsed();
        update(next);
      }
      if (isNew) {
        countLeaving = () => reportAnalysis({ moves, storyMs, leftMs: elapsed() });
      }
      const analysis = await analyse(game, remembering, { signal, onUpdate, ...card });
      if (signal.aborted) return;
      if (isNew) reportAnalysis({ moves, ms: elapsed(), storyMs });
      finish(analysis);
    }
    read()
      .catch((err) => {
        if (signal.aborted) return;
        console.error("Couldn't analyse the game", err);
        reportAnalysis({ moves });
        reportError(err);
        const problem = engineProblemOf(err);
        if (problem === "engine") countUse("problem_engine");
        finish({ phase: "failed", problem });
      })
      .finally(() => {
        engine.stop();
        release();
      });

    return () => {
      if (!isFinished.current) countLeaving();
      controller.abort();
      engine.stop();
      release();
    };
  }, [game, startsWithHook, focus, isExample, isVisible]);

  return { analysis: state, needsStockfish };
}
