import { useEffect } from "react";
import { prefersStillness } from "@/motion.js";

const STEP_MS = 1000;

export function startLine(line, step = 0) {
  if (!prefersStillness()) return { line, step };
  return { line, step: line.kind === "best" ? 1 : line.moves.length, isWalked: true };
}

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
