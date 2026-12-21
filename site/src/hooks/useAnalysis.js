import { useEffect, useState } from "react";
import { analyseGame } from "@insights/analysis.js";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { readAnalysis, saveAnalysis } from "@/games/saved.js";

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
      const analysis = await analyseGame(game, engine, { onUpdate: update, startsWithHook, focus });
      if (isCurrent) await saveAnalysis(game, analysis);
    }
    analyse()
      .catch((err) => {
        console.error("Couldn't analyse the game", err);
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
