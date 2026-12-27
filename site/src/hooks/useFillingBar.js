import { useEffect, useEffectEvent, useState } from "react";
import { BAR_FILLS_MS } from "@insights/progress.js";
import { hasStory } from "@/library/analyses.js";

export function useFillingBar(analysis) {
  const [shown, setShown] = useState(analysis);
  const isFilling = shown.phase === "reading" && shown.read > 0 && hasStory(analysis);
  if (!isFilling && shown !== analysis) setShown(analysis);

  const showStory = useEffectEvent(() => setShown(analysis));
  useEffect(() => {
    if (!isFilling) return undefined;
    const timer = setTimeout(showStory, BAR_FILLS_MS);
    return () => clearTimeout(timer);
  }, [isFilling]);

  return isFilling ? { ...shown, isRead: true } : analysis;
}
