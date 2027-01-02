import { isFair, turnOf } from "@/game/moments.js";
import { isHasty } from "@/game/pace.js";
import { REASONS, STORIES } from "@/game/reasons.js";

const FEWEST_TO_BE_A_PATTERN = 2;
const BETTER_MOVE = "betterMove";
export const HASTY = "hasty";
const PATTERNS = new Set([
  HASTY,
  ...[...Object.values(STORIES), ...Object.values(REASONS)].map(({ pattern }) => pattern ?? BETTER_MOVE),
]);

export const isPattern = (name) => PATTERNS.has(name);

function unnamedPatternOf(game, turn) {
  return turn?.mine && !isFair(turn) && isHasty(game, game.moves[turn.ply]) ? HASTY : BETTER_MOVE;
}

export function patternOf(game, analysis) {
  const turn = turnOf(analysis);
  return STORIES[analysis.story.kind]?.pattern ?? REASONS[turn?.reason.kind]?.pattern ?? unnamedPatternOf(game, turn);
}

export function costOf(analysis) {
  const turn = turnOf(analysis);
  if (turn) return turn.before - turn.after;
  return ["clock", "resign"].includes(STORIES[analysis.story.kind]?.pattern) ? analysis.chances.at(-1) : 0;
}

export function countPatterns(patterns, chosen = null, fewest = FEWEST_TO_BE_A_PATTERN) {
  const counts = Map.groupBy(patterns, (pattern) => pattern);
  if (chosen && !counts.has(chosen)) counts.set(chosen, []);
  return Array.from(counts, ([pattern, { length }]) => ({ pattern, count: length }))
    .filter(({ pattern, count }) => count >= fewest || pattern === chosen)
    .toSorted((a, b) => (a.pattern === BETTER_MOVE) - (b.pattern === BETTER_MOVE) || b.count - a.count);
}

export function countMistakes(patterns, chosen = null) {
  const repeated = countPatterns(patterns, chosen);
  return repeated.some(({ count }) => count >= FEWEST_TO_BE_A_PATTERN) ? repeated : countPatterns(patterns, chosen, 1);
}
