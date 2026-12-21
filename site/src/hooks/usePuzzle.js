import { useEffect } from "react";
import { isPlayedOut, isYourPiece, judge, judgeOnLine, movesFrom, playAnswer } from "@/game/moments.js";
import { startPuzzle } from "@/game/puzzle.js";
import { countUse } from "@/usage.js";

const ANSWER_MS = 1000;

export function usePuzzle({ engine, game, view, setView, isActive = true, onSolved }) {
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
    const move = view.picked && movesFrom(fen, view.picked).find(({ to }) => to === square);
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
      if (!isPlayedOut(view)) return;
      countUse("solve");
      onSolved();
      return;
    }
    try {
      const verdict = await judge(engine, game, view.quiz, move);
      countUse(verdict.isGood ? "solve" : "miss");
      if (verdict.isGood) onSolved();
      settle({ status: "judged", ...verdict });
    } catch (err) {
      console.error("Couldn't judge the move", err);
      settle({ status: "failed" });
    }
  }

  return {
    pick: isActive ? pick : null,
    canDrag: (square) => isActive && !view.attempt && isYourPiece(view.fen, square),
    takeBack: () => setView({ ...view, picked: null, attempt: null }),
    startAgain: () => setView({ ...view, ...startPuzzle(view.quiz) }),
    showAnswer: () => {
      countUse("showAnswer");
      setView({ ...view, isShown: true, picked: null });
    },
  };
}
