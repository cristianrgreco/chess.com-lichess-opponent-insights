import { useEffect, useEffectEvent, useRef } from "react";
import { DOUBLE_TAP_MS } from "@/double-press.js";
import { engineProblemOf } from "@/engine/download.js";
import { goesOn, playAnswer, playOnLine, startPuzzle } from "@/game/puzzle.js";
import {
  answerWhatIf,
  canPick,
  canTry,
  findMove,
  judgedTry,
  pathOf,
  pickPiece,
  playFollowing,
  questionFor,
  startWhatIf,
  triedShown,
  withAnswer,
} from "@/game/what-if.js";
import { prefersStillness } from "@/motion.js";
import { countUse, reportError } from "@/usage/usage.js";

const STEP_MS = 1000;
const NEW_QUESTION = { hasMissed: false, wasShown: false, isCounted: false };

function nameSolution({ hasMissed, wasShown }) {
  if (wasShown) return "solveShown";
  return hasMissed ? "solveLater" : "solveFirst";
}

export function useTries({ engine, game, view, setView, quiz = null, isActive = true, onTry, onSolved }) {
  const question = view.mode === "try" ? view : (view.question ?? view.yours?.view.question ?? null);
  const questionPly = question?.quiz.ply ?? null;
  const progress = useRef(NEW_QUESTION);
  const startQuestion = useEffectEvent(() => {
    progress.current = NEW_QUESTION;
    countUse("startTry");
  });
  useEffect(() => {
    if (isActive && questionPly !== null) startQuestion();
  }, [isActive, questionPly]);

  const judged = judgedTry(view);
  const judgedMove = judged?.attempt.move ?? null;
  const told = useRef(new WeakSet());
  const tell = useEffectEvent(() => {
    if (told.current.has(judgedMove)) return;
    told.current.add(judgedMove);
    if (!judged.attempt.isGood) {
      countUse("miss");
      progress.current = { ...progress.current, hasMissed: true };
      return;
    }
    if (!progress.current.isCounted) countUse(nameSolution(progress.current));
    progress.current = { ...progress.current, isCounted: true };
    onSolved(progress.current);
  });
  useEffect(() => {
    if (judgedMove) tell();
  }, [judgedMove]);

  const isPlaying = view.mode === "whatIf" && !view.isWalked && view.step < pathOf(view).length;
  const { tried, step } = view;
  useEffect(() => {
    if (!isPlaying) return undefined;
    const timer = setTimeout(
      () => setView((current) => (current?.tried === tried ? { ...current, step: current.step + 1 } : current)),
      STEP_MS,
    );
    return () => clearTimeout(timer);
  }, [isPlaying, tried, step, setView]);

  const isAnswering = isActive && view.mode === "try" && Boolean(view.attempt);
  useEffect(() => {
    if (!isAnswering) return undefined;
    const timer = setTimeout(
      () => setView((current) => (current?.mode === "try" && current.attempt ? playAnswer(current) : current)),
      STEP_MS,
    );
    return () => clearTimeout(timer);
  }, [isAnswering, setView]);

  async function ask(asked, move) {
    setView(asked);
    const settle = (answer) => setView((current) => withAnswer(current, move, answer));
    try {
      settle(await answerWhatIf(engine, game, asked, move));
    } catch (err) {
      console.error("Couldn't answer what if", err);
      reportError(err);
      settle({ status: "failed", problem: engineProblemOf(err) });
    }
  }

  function play(move) {
    onTry();
    const asked = questionFor(view, quiz);
    if (!asked) countUse("tryAnyMove");
    if (asked && view.mode !== "whatIf" && goesOn(asked, move)) return setView(playOnLine(asked, move));
    return ask(startWhatIf(game, view, move, asked), move);
  }

  const lastPlayed = useRef(null);
  const wasJustPlayedTo = (square) =>
    lastPlayed.current?.square === square && Date.now() - lastPlayed.current.at < DOUBLE_TAP_MS;

  function pick(square) {
    if (wasJustPlayedTo(square)) return null;
    const move = findMove(game, view, square);
    lastPlayed.current = move ? { square, at: Date.now() } : null;
    if (move) {
      play(move);
      return null;
    }
    const next = pickPiece(game, view, square);
    setView(next);
    return next.picked;
  }

  const canPlay = isActive && canTry(view);
  return {
    pick: canPlay ? pick : null,
    canDrag: (square) => canPlay && canPick(game, view, square),
    askAgain() {
      const { move } = triedShown(view);
      ask(withAnswer(view, move, { status: "checking" }), move);
    },
    playOn() {
      countUse("showNext");
      setView(playFollowing(view, prefersStillness()));
    },
    takeBack: () => setView(view.question),
    startAgain: () => setView({ ...question, ...startPuzzle(question.quiz) }),
    showAnswer() {
      countUse("showAnswer");
      progress.current = { ...progress.current, wasShown: true };
      setView({ ...view, isShown: true, picked: null });
    },
  };
}
