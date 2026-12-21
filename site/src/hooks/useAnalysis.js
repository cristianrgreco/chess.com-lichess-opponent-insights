import { useEffect, useState } from "react";
import { analyseGame } from "@insights/analysis.js";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { createRememberingEngine } from "@/engine/remembering-engine.js";
import { holdReading } from "@/games/library.js";
import { readAnalysis, readAnswers, saveAnalysis } from "@/games/saved.js";
import { sendReport } from "@/reports.js";

export function useAnalysis(game, { startsWithHook, focus = null }) {
  const [state, setState] = useState({ phase: "reading", read: 0, chances: [] });

  useEffect(() => {
    const engine = createBrowserEngine();
    const release = holdReading();
    let isCurrent = true;
    const update = (next) => isCurrent && setState(next);

    async function analyse() {
      const saved = await readAnalysis(game);
      if (saved) return update(saved);
      const known = await readAnswers(game);
      const remembering = createRememberingEngine(engine, known);
      if (!isCurrent) return;
      const started = performance.now();
      const analysis = await analyseGame(game, remembering, { onUpdate: update, startsWithHook, focus });
      if (!isCurrent) return;
      if (!known) sendReport({ type: "analysis", ms: Math.round(performance.now() - started) });
      await saveAnalysis(game, analysis);
    }
    analyse()
      .catch((err) => {
        if (!isCurrent) return;
        console.error("Couldn't analyse the game", err);
        sendReport({ type: "analysis", ms: null });
        update({ phase: "failed" });
      })
      .finally(() => {
        engine.stop();
        release();
      });

    return () => {
      isCurrent = false;
      engine.stop();
      release();
    };
  }, [game, startsWithHook, focus]);

  return state;
}
