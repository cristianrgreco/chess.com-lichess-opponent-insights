import { Chess } from "chess.js";
import { STRONGEST, WEAKEST } from "@/library/opponent.js";

const WON = 95;
const LOST = 10;
const WON_FOR = 5;
const LOST_FOR = 3;
const WINNING = 70;
const AHEAD = 60;
const HOLDING = 35;
const LEEWAY = 5;
const LOWEST_GOAL = 40;
const HIGHEST_GOAL = 75;
const HARDER_BY = 50;
const ROUNDED_TO = 50;

const MOVES = { opening: 8, stay: 10, level: 10, win: Infinity, hold: 15 };

const keeping = (before) =>
  Math.max(LOWEST_GOAL, Math.min(HIGHEST_GOAL, Math.floor((before - LEEWAY) / LEEWAY) * LEEWAY));

function nameGoal(part, before) {
  if (part === "opening") return "opening";
  if (part === "endgame") return before >= WINNING ? "win" : "hold";
  return before >= AHEAD ? "stay" : "level";
}

export function goalOf({ part, before }) {
  const name = nameGoal(part, before);
  const chance = { win: WON, hold: HOLDING }[name] ?? keeping(before);
  return { name, moves: MOVES[name], chance };
}

export const opponentRating = (rating, wins = 0) =>
  Math.max(
    WEAKEST,
    Math.min(STRONGEST, Math.round((rating + HARDER_BY + wins * 2 * HARDER_BY) / ROUNDED_TO) * ROUNDED_TO),
  );

export const countDecided = ({ wonFor, lostFor }, chance) => ({
  wonFor: chance >= WON ? wonFor + 1 : 0,
  lostFor: chance < LOST ? lostFor + 1 : 0,
});

export function chanceWhenOver(chess) {
  if (chess.isCheckmate()) return 0;
  return chess.isGameOver() ? 50 : null;
}

export function endOf({ fen, ply, wonFor, lostFor, moves, chance }, side, goal) {
  const chess = new Chess(fen);
  const isYourTurn = (ply % 2 === 0) === (side === "white");
  if (chess.isCheckmate()) return isYourTurn ? "missed" : "mate";
  if (chess.isGameOver()) return goal.name === "win" ? "drawn" : "reached";
  if (!isYourTurn || moves === 0) return null;
  if (wonFor >= WON_FOR) return "resigned";
  if (lostFor >= LOST_FOR) return "missed";
  if (moves < goal.moves) return null;
  return chance >= goal.chance ? "reached" : "missed";
}

const GOOD_ENDS = ["mate", "resigned", "reached"];
export const isGoodEnd = (end) => GOOD_ENDS.includes(end);
