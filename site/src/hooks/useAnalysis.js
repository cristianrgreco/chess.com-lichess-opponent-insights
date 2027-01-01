import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { isAboutOneMove } from "@insights/hook.js";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { engineProblemOf } from "@/engine/download.js";
import { createRememberingEngine } from "@/engine/remembering-engine.js";
import { openingMoment } from "@/game/moments.js";
import { analyse, analysisOf, hasStory, recall, saysLess } from "@/library/analyses.js";
import { holdReading } from "@/library/background-reading.js";
import { readExampleAnswers } from "@/library/example-answers.js";
import { isListed } from "@/library/lists.js";
import { getLibrary } from "@/library/store.js";
import { readAnswers } from "@/storage/saved.js";
import { countUse, reportAnalysis, reportError, reportReturn } from "@/usage/usage.js";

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
  return !card.cardAnswers && isListed(getLibrary().lists, game) ? READING : RECALLING;
}

function follow(shown, next) {
  if (next === READING) return shown.phase === "recalling" ? next : shown;
  if (!hasStory(shown)) return next;
  return hasStory(next) && !saysLess(next, shown) ? next : shown;
}

function giveUp(shown, known, problem) {
  const story = hasStory(shown) ? shown : known;
  if (!story) return { phase: "failed", problem };
  return story.phase === "complete" ? story : { ...story, phase: "interrupted", problem };
}

function showOnceAsked(engine, show, { isAsked }) {
  let latest = READING;
  return {
    engine: {
      evaluate(...question) {
        if (!isAsked) show(latest);
        isAsked = true;
        return engine.evaluate(...question);
      },
      stop: () => engine.stop(),
    },
    update(next) {
      latest = next;
      if (isAsked || hasStory(next)) show(next);
    },
  };
}

const startAgain = (shown) => (hasStory(shown) ? { ...shown, phase: "explaining" } : READING);

export function useAnalysis(
  game,
  { startsWithHook, focus = null, isExample = false, cardAnswers = null, cardKind = null },
) {
  const [state, setState] = useState(() => findOpening(game, { startsWithHook, focus, cardAnswers }));
  const [needsStockfish, setNeedsStockfish] = useState(!isExample);
  const [attempt, setAttempt] = useState(0);
  const isVisible = useSyncExternalStore(subscribeToShowing, isShowing);
  const answers = useRef(null);
  const isFinished = useRef(state.phase === "complete");
  const leaving = useRef(null);

  useEffect(() => {
    if (!isVisible || isFinished.current) return undefined;
    const engine = createBrowserEngine();
    const moves = game.moves.length;
    const release = holdReading();
    const controller = new AbortController();
    const { signal } = controller;
    let countLeaving = () => {};
    if (leaving.current) reportReturn(leaving.current);
    leaving.current = null;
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
      if (kept || !cardAnswers) update(kept ?? READING);
      const known = await readingKnown;
      if (signal.aborted) return;
      if (!known) setNeedsStockfish(true);
      const waiting = showOnceAsked(engine, update, { isAsked: !cardAnswers });
      const remembering = createRememberingEngine(waiting.engine, { ...cardAnswers, ...known });
      answers.current = remembering.answers;
      const isNew = !recalled && !known;
      const started = performance.now();
      const elapsed = () => Math.round(performance.now() - started);
      let storyMs = null;
      function onUpdate(next) {
        if (hasStory(next)) storyMs ??= elapsed();
        waiting.update(next);
      }
      if (isNew) {
        countLeaving = () => {
          const leftTo = isShowing() ? "page" : "elsewhere";
          reportAnalysis({ moves, storyMs, leftMs: elapsed(), leftTo, cardKind });
          leaving.current = { leftAt: Date.now(), storyMs, cardKind };
        };
      }
      const analysis = await analyse(game, remembering, { signal, onUpdate, ...card });
      if (signal.aborted) return;
      if (isNew) reportAnalysis({ moves, ms: elapsed(), storyMs, cardKind });
      finish(analysis);
    }
    read()
      .catch((err) => {
        if (signal.aborted) return;
        console.error("Couldn't analyse the game", err);
        reportAnalysis({ moves, cardKind });
        reportError(err);
        const problem = engineProblemOf(err);
        if (problem === "engine") countUse("problem_engine");
        const known = analysisOf(game);
        countLeaving = () => {};
        isFinished.current = true;
        setState((shown) => giveUp(shown, known, problem));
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
  }, [game, startsWithHook, focus, isExample, cardAnswers, cardKind, isVisible, attempt]);

  function tryAgain() {
    isFinished.current = false;
    setState(startAgain);
    setAttempt(attempt + 1);
  }

  return { analysis: state, needsStockfish, tryAgain };
}
