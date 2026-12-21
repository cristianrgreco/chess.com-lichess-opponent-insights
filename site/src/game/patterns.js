import { turnOf } from "@/game/moments.js";

const FEWEST_TO_BE_A_PATTERN = 2;
const BY_STORY = { outOfTimeAhead: "clock", resignedEven: "resign", outplayed: "slide" };
const BY_REASON = {
  pieceMovedIntoDanger: "danger",
  pieceLeft: "danger",
  ignoredThreat: "threat",
  ignoredMaterialThreat: "threat",
  ignoredMateThreat: "threat",
  losesMaterial: "tactic",
  fork: "tactic",
  trapped: "tactic",
  promotion: "tactic",
  allowsSacrifice: "tactic",
  allowsMate: "mate",
  kingAttack: "king",
  perpetualCheck: "king",
  missesPiece: "chance",
  missesMaterial: "chance",
  missesPromotion: "chance",
  missesSacrifice: "chance",
  missesMate: "chance",
};

export function patternOf(analysis) {
  return BY_STORY[analysis.story.kind] ?? BY_REASON[turnOf(analysis)?.reason.kind] ?? "betterMove";
}

export function costOf(analysis) {
  const turn = turnOf(analysis);
  if (turn) return turn.before - turn.after;
  return ["clock", "resign"].includes(patternOf(analysis)) ? analysis.chances.at(-1) : 0;
}

export function countPatterns(analyses) {
  const counts = Map.groupBy(analyses, patternOf);
  return Array.from(counts, ([pattern, { length }]) => ({ pattern, count: length }))
    .filter(({ count }) => count >= FEWEST_TO_BE_A_PATTERN)
    .toSorted((a, b) => (a.pattern === "betterMove") - (b.pattern === "betterMove") || b.count - a.count);
}
