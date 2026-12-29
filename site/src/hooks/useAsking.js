import { useRef, useState } from "react";
import { engineProblemOf } from "@/engine/download.js";
import { isSameView } from "@/game/view.js";
import { reportError } from "@/usage/usage.js";

export function useAsking(view) {
  const [failure, setFailure] = useState(null);
  const latest = useRef(null);

  function forget() {
    latest.current = null;
    setFailure(null);
  }

  async function ask(action, question, onAnswer) {
    forget();
    latest.current = question;
    const isLatest = () => latest.current === question;
    try {
      const answer = await question();
      if (isLatest()) onAnswer(answer);
    } catch (err) {
      console.error(`Couldn't answer ${action}`, err);
      reportError(err);
      if (isLatest()) setFailure({ view, action, problem: engineProblemOf(err) });
    }
  }

  return { ask, forget, failure: failure && isSameView(failure.view, view) ? failure : null };
}
