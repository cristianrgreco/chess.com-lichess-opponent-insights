import { turnOf } from "@/game/moments.js";
import { REASONS, STORIES } from "@/game/reasons.js";

export const FEWEST_LOST = 3;
export const ENOUGH_LOST = 10;
const FEWEST_TO_BE_A_PATTERN = 2;

export function patternOf(analysis) {
  return STORIES[analysis.story.kind]?.pattern ?? REASONS[turnOf(analysis)?.reason.kind]?.pattern ?? "betterMove";
}

export function costOf(analysis) {
  const turn = turnOf(analysis);
  if (turn) return turn.before - turn.after;
  return ["clock", "resign"].includes(patternOf(analysis)) ? analysis.chances.at(-1) : 0;
}

export function countPatterns(analyses, chosen = null) {
  const counts = Map.groupBy(analyses, patternOf);
  if (chosen && !counts.has(chosen)) counts.set(chosen, []);
  return Array.from(counts, ([pattern, { length }]) => ({ pattern, count: length }))
    .filter(({ pattern, count }) => count >= FEWEST_TO_BE_A_PATTERN || pattern === chosen)
    .toSorted((a, b) => (a.pattern === "betterMove") - (b.pattern === "betterMove") || b.count - a.count);
}
