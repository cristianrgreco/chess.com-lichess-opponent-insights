import { useEffect, useState } from "react";

export default function useAnalysisProgress() {
  const [progress, setProgress] = useState(null);

  useEffect(() => {
    const { onMessage } = chrome.runtime;
    const listener = (message) => {
      if (message.action === "POSTGAME_PROGRESS") setProgress(message);
    };
    onMessage.addListener(listener);
    return () => onMessage.removeListener(listener);
  }, []);

  return progress;
}
