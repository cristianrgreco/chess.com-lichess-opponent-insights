import { useEffect, useEffectEvent, useState } from "react";
import { BAR_FILLS_MS } from "@insights/progress.js";

const STORY_PHASES = ["explaining", "complete"];

export function useFillingBar(analysis) {
  const [shown, setShown] = useState(analysis);
  const isFilling = shown.phase === "reading" && shown.read > 0 && STORY_PHASES.includes(analysis.phase);
  if (!isFilling && shown !== analysis) setShown(analysis);

  const showStory = useEffectEvent(() => setShown(analysis));
  useEffect(() => {
    if (!isFilling) return undefined;
    const timer = setTimeout(showStory, BAR_FILLS_MS);
    return () => clearTimeout(timer);
  }, [isFilling]);

  return isFilling ? { ...shown, isRead: true } : analysis;
}
