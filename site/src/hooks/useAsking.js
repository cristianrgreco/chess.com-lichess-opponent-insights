import { useRef, useState } from "react";
import { engineProblemOf } from "@/engine/download.js";
import { isSameView } from "@/game/view.js";
import { reportError } from "@/usage/usage.js";

export function useAsking(view) {
  const [failure, setFailure] = useState(null);
  const [isAsking, setIsAsking] = useState(false);
  const latest = useRef(null);

  function forget() {
    latest.current = null;
    setFailure(null);
    setIsAsking(false);
  }

  async function ask(action, question, onAnswer) {
    forget();
    latest.current = question;
    setIsAsking(true);
    const isLatest = () => latest.current === question;
    try {
      const answer = await question();
      if (!isLatest()) return;
      setIsAsking(false);
      onAnswer(answer);
    } catch (err) {
      console.error(`Couldn't answer ${action}`, err);
      reportError(err);
      if (!isLatest()) return;
      setIsAsking(false);
      setFailure({ view, action, problem: engineProblemOf(err) });
    }
  }

  return { ask, forget, isAsking, failure: failure && isSameView(failure.view, view) ? failure : null };
}
