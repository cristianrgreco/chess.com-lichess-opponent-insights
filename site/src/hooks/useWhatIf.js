import { useRef } from "react";
import { engineProblemOf } from "@/engine/download.js";
import { isYourPiece } from "@/game/puzzle.js";
import { answerWhatIf, canTry, fenShown, playableAt, startWhatIf } from "@/game/what-if.js";
import { prefersStillness } from "@/motion.js";
import { reportError } from "@/usage/usage.js";

export function useWhatIf({ engine, game, view, setView, forget }) {
  const latest = useRef(null);
  const isOpen = canTry(view);

  async function ask(asked) {
    latest.current = asked;
    setView(asked);
    const settle = (result) => setView((current) => (current === asked ? { ...asked, ...result } : current));
    try {
      settle({ status: "answered", ...(await answerWhatIf(engine, game, asked)) });
    } catch (err) {
      if (latest.current !== asked) return;
      console.error("Couldn't answer what if", err);
      reportError(err);
      settle({ status: "failed", problem: engineProblemOf(err) });
    }
  }

  function pick(square) {
    const move = view.picked && playableAt(game, view, view.picked).find(({ to }) => to === square);
    forget();
    if (move) return ask(startWhatIf(view, move));
    const isNewPiece = isYourPiece(fenShown(game, view), square) && square !== view.picked;
    setView({ ...view, picked: isNewPiece ? square : null });
  }

  return {
    pick: isOpen ? pick : null,
    canDrag: (square) => isOpen && isYourPiece(fenShown(game, view), square),
    askAgain: () => ask({ ...view, status: "checking" }),
    playOn() {
      const { tried, following } = view;
      const isStill = prefersStillness();
      setView({ ...view, step: tried.length + (isStill ? following.length : 0), picked: null, isWalked: isStill });
    },
  };
}
