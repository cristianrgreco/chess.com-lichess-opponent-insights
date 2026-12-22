import { useEffect } from "react";
import { prefersStillness } from "@/motion.js";

const STEP_MS = 1000;

export const startLine = (line, step = 0) => ({ line, step: prefersStillness() ? line.moves.length : step });

export function useLinePlayback(shown, setShown) {
  const { line = null, step = 0, isWalked = false } = shown ?? {};
  const isPlaying = line !== null && !isWalked && step < line.moves.length;

  useEffect(() => {
    if (!isPlaying) return undefined;
    const timer = setTimeout(
      () => setShown((current) => (current?.line === line ? { ...current, step: current.step + 1 } : current)),
      STEP_MS,
    );
    return () => clearTimeout(timer);
  }, [isPlaying, line, step, setShown]);
}
