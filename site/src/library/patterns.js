import { turnOf } from "@/game/moments.js";
import { REASONS, STORIES } from "@/game/reasons.js";

export const FEWEST_LOST = 3;
export const ENOUGH_LOST = 10;
const FEWEST_TO_BE_A_PATTERN = 2;
const BETTER_MOVE = "betterMove";
const PATTERNS = new Set(
  [...Object.values(STORIES), ...Object.values(REASONS)].map(({ pattern }) => pattern ?? BETTER_MOVE),
);

export const isPattern = (name) => PATTERNS.has(name);

export function patternOf(analysis) {
  return STORIES[analysis.story.kind]?.pattern ?? REASONS[turnOf(analysis)?.reason.kind]?.pattern ?? BETTER_MOVE;
}

export function costOf(analysis) {
  const turn = turnOf(analysis);
  if (turn) return turn.before - turn.after;
  return ["clock", "resign"].includes(patternOf(analysis)) ? analysis.chances.at(-1) : 0;
}

export function countPatterns(analyses, chosen = null, fewest = FEWEST_TO_BE_A_PATTERN) {
  const counts = Map.groupBy(analyses, patternOf);
  if (chosen && !counts.has(chosen)) counts.set(chosen, []);
  return Array.from(counts, ([pattern, { length }]) => ({ pattern, count: length }))
    .filter(({ pattern, count }) => count >= fewest || pattern === chosen)
    .toSorted((a, b) => (a.pattern === BETTER_MOVE) - (b.pattern === BETTER_MOVE) || b.count - a.count);
}

export const isRepeated = ({ count }) => count >= FEWEST_TO_BE_A_PATTERN;

export function countMistakes(analyses, chosen) {
  const mistakes = countPatterns(analyses, chosen, 1);
  return mistakes.some(isRepeated) ? countPatterns(analyses, chosen) : mistakes;
}
