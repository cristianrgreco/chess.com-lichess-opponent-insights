import { useState } from "react";
import { engineProblemOf } from "@/engine/download.js";
import { isSameView } from "@/game/view.js";
import { reportError } from "@/usage/usage.js";

export function useAsking(view) {
  const [failure, setFailure] = useState(null);

  async function ask(action, question, onAnswer) {
    setFailure(null);
    try {
      onAnswer(await question());
    } catch (err) {
      console.error(`Couldn't answer ${action}`, err);
      reportError(err);
      setFailure({ view, action, problem: engineProblemOf(err) });
    }
  }

  return { ask, failure: failure && isSameView(failure.view, view) ? failure : null };
}
