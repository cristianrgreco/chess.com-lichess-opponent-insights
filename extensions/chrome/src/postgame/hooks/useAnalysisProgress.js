import { useEffect, useState } from "react";
import { canRequestCards } from "@/postgame/request-card.js";

export default function useAnalysisProgress() {
  const [progress, setProgress] = useState(null);

  useEffect(() => {
    if (!canRequestCards()) return undefined;
    const { onMessage } = chrome.runtime;
    const listener = (message) => {
      if (message.action === "POSTGAME_PROGRESS") setProgress(message);
    };
    onMessage.addListener(listener);
    return () => onMessage.removeListener(listener);
  }, []);

  return progress;
}
