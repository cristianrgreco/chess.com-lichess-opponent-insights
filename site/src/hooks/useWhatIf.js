import { useEffect, useRef } from "react";
import { DOUBLE_TAP_MS } from "@/double-press.js";
import { engineProblemOf } from "@/engine/download.js";
import {
  answerWhatIf,
  canPick,
  canTry,
  findMove,
  pathOf,
  pickPiece,
  playFollowing,
  startWhatIf,
  triedShown,
  withAnswer,
} from "@/game/what-if.js";
import { prefersStillness } from "@/motion.js";
import { countUse, reportError } from "@/usage/usage.js";

const STEP_MS = 1000;

export function useWhatIf({ engine, game, view, setView, onTry }) {
  const isPlaying = view.mode === "whatIf" && !view.isWalked && view.step < pathOf(view).length;
  const { tried, step } = view;
  const lastPlayed = useRef(null);

  useEffect(() => {
    if (!isPlaying) return undefined;
    const timer = setTimeout(
      () => setView((current) => (current?.tried === tried ? { ...current, step: current.step + 1 } : current)),
      STEP_MS,
    );
    return () => clearTimeout(timer);
  }, [isPlaying, tried, step, setView]);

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

  const wasJustPlayedTo = (square) =>
    lastPlayed.current?.square === square && Date.now() - lastPlayed.current.at < DOUBLE_TAP_MS;

  function pick(square) {
    if (wasJustPlayedTo(square)) return null;
    const move = findMove(game, view, square);
    lastPlayed.current = move ? { square, at: Date.now() } : null;
    if (move) {
      countUse("tryAnyMove");
      onTry();
      ask(startWhatIf(game, view, move), move);
      return null;
    }
    const next = pickPiece(game, view, square);
    setView(next);
    return next.picked;
  }

  return {
    pick: canTry(view) ? pick : null,
    canDrag: (square) => canTry(view) && canPick(game, view, square),
    askAgain() {
      const { move } = triedShown(view);
      ask(withAnswer(view, move, { status: "checking" }), move);
    },
    playOn: () => setView(playFollowing(view, prefersStillness())),
  };
}
