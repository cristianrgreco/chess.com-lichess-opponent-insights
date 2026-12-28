import { useMemo } from "react";
import { insightKeyOf, isAllLearned, nextInsight } from "@/game/quiz.js";

export function useNextInsight(game, analysis, { moment, learned }) {
  const insight = useMemo(
    () => nextInsight(game, analysis, new Set(learned).add(insightKeyOf(moment))),
    [game, analysis, moment, learned],
  );
  const isFinished = useMemo(() => isAllLearned(game, analysis, learned), [game, analysis, learned]);
  return { insight, isFinished };
}
