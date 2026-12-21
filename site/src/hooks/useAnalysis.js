import { useEffect, useState } from "react";
import { analyseGame } from "@insights/analysis.js";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { readAnalysis, saveAnalysis } from "@/games/saved.js";
import { sendReport } from "@/reports.js";

export function useAnalysis(game, { startsWithHook, focus = null }) {
  const [state, setState] = useState({ phase: "reading", read: 0, chances: [] });

  useEffect(() => {
    const engine = createBrowserEngine();
    let isCurrent = true;
    const update = (next) => isCurrent && setState(next);

    async function analyse() {
      const saved = await readAnalysis(game);
      if (saved) return update(saved);
      if (!isCurrent) return;
      const started = performance.now();
      const analysis = await analyseGame(game, engine, { onUpdate: update, startsWithHook, focus });
      if (!isCurrent) return;
      sendReport({ type: "analysis", ms: Math.round(performance.now() - started) });
      await saveAnalysis(game, analysis);
    }
    analyse()
      .catch((err) => {
        if (!isCurrent) return;
        console.error("Couldn't analyse the game", err);
        sendReport({ type: "analysis", ms: null });
        update({ phase: "failed" });
      })
      .finally(() => engine.stop());

    return () => {
      isCurrent = false;
      engine.stop();
    };
  }, [game, startsWithHook, focus]);

  return state;
}
