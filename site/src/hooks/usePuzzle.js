import { useEffect, useEffectEvent, useRef } from "react";
import { isPlayedOut, isYourPiece, judge, judgeOnLine, playableMoves, playAnswer, startPuzzle } from "@/game/puzzle.js";
import { engineProblemOf } from "@/engine/download.js";
import { countUse, reportError } from "@/usage/usage.js";

const ANSWER_MS = 1000;
const NEW_TRY = { hasMissed: false, wasShown: false, isCounted: false };

function nameSolution({ hasMissed, wasShown }) {
  if (wasShown) return "solveShown";
  return hasMissed ? "solveLater" : "solveFirst";
}

export function usePuzzle({ engine, game, view, setView, isActive, onSolved }) {
  const puzzlePly = view.quiz?.ply ?? null;
  const tried = useRef(NEW_TRY);
  const startTry = useEffectEvent(() => {
    if (view.attempt) return;
    tried.current = NEW_TRY;
    countUse("startTry");
  });
  useEffect(() => {
    if (isActive && puzzlePly !== null) startTry();
  }, [isActive, puzzlePly]);

  const beingChecked = useRef(null);
  const isChecking = view.attempt?.status === "checking";
  useEffect(() => {
    if (!isChecking) return undefined;
    return () => {
      beingChecked.current = null;
    };
  }, [isChecking]);

  function solve() {
    if (!tried.current.isCounted) countUse(nameSolution(tried.current));
    tried.current = { ...tried.current, isCounted: true };
    onSolved();
  }

  function miss() {
    countUse("miss");
    tried.current = { ...tried.current, hasMissed: true };
  }

  const isAnswering = isActive && Boolean(view.attempt?.isOnLine) && !isPlayedOut(view);
  useEffect(() => {
    if (!isAnswering) return undefined;
    const timer = setTimeout(
      () => setView((current) => (current?.attempt?.isOnLine ? playAnswer(current) : current)),
      ANSWER_MS,
    );
    return () => clearTimeout(timer);
  }, [isAnswering, view.step, setView]);

  function pick(square) {
    if (!isActive || view.attempt) return;
    const { fen } = view;
    const move = view.picked && playableMoves(fen, view.picked).find(({ to }) => to === square);
    if (move) return attempt(move);
    const isNewPiece = isYourPiece(fen, square) && square !== view.picked;
    setView({ ...view, picked: isNewPiece ? square : null });
  }

  async function attempt(move) {
    const settle = (result) =>
      setView((current) => (current?.attempt?.move === move ? { ...current, attempt: { move, ...result } } : current));
    const onLine = judgeOnLine(view, move);
    setView({
      ...view,
      picked: null,
      attempt: onLine ? { move, status: "judged", ...onLine } : { move, status: "checking" },
    });
    if (onLine) {
      if (isPlayedOut(view)) solve();
      return;
    }
    beingChecked.current = move;
    try {
      const verdict = await judge(engine, game, view.quiz, move);
      if (beingChecked.current !== move) return;
      if (verdict.isGood) solve();
      else miss();
      settle({ status: "judged", ...verdict });
    } catch (err) {
      console.error("Couldn't judge the move", err);
      reportError(err);
      settle({ status: "failed", problem: engineProblemOf(err) });
    }
  }

  return {
    pick: isActive ? pick : null,
    canDrag: (square) => isActive && !view.attempt && isYourPiece(view.fen, square),
    checkAgain: () => attempt(view.attempt.move),
    takeBack: () => setView({ ...view, picked: null, attempt: null }),
    startAgain: () => setView({ ...view, ...startPuzzle(view.quiz) }),
    showAnswer: () => {
      countUse("showAnswer");
      tried.current = { ...tried.current, wasShown: true };
      setView({ ...view, isShown: true, picked: null });
    },
  };
}
