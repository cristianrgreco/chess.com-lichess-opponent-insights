import { useEffect, useState } from "react";

export default function useAnalysisProgress() {
  const [progress, setProgress] = useState(null);

  useEffect(() => {
    const listener = (message) => {
      if (message.action === "POSTGAME_PROGRESS") setProgress(message);
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, []);

  return progress;
}
