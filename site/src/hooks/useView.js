import { useMemo, useState } from "react";
import { withAnswers } from "@/game/what-if.js";

export function useView(first) {
  const [chosen, setView] = useState(first);
  const [answers, setAnswers] = useState(() => new Map());
  const view = useMemo(() => withAnswers(chosen, answers), [chosen, answers]);
  const noteAnswer = (move, answer) => setAnswers((known) => new Map(known).set(move, answer));
  return { chosen, view, setView, answers, noteAnswer };
}
