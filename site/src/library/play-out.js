import { Chess } from "chess.js";
import { STRONGEST, WEAKEST } from "@/library/opponent.js";
import { isOpening } from "@/library/parts.js";

export const WON = 95;
export const LENGTH = 10;
const WINNING = 70;
const WON_FOR = 10;
const HELD_FOR = 15;
const TARGETS = { opening: 50, middlegame: 60, hold: 35 };
const HARDER_BY = 50;
const ROUNDED_TO = 50;

export function goalOf({ part, before }) {
  if (part !== "endgame") return part;
  return before >= WINNING ? "win" : "hold";
}

export const opponentRating = (rating, wins = 0) =>
  Math.max(
    WEAKEST,
    Math.min(STRONGEST, Math.round((rating + HARDER_BY + wins * 2 * HARDER_BY) / ROUNDED_TO) * ROUNDED_TO),
  );

export function endOf({ fen, ply, wonFor, moves, chance }, side, goal) {
  const chess = new Chess(fen);
  const isYourTurn = (ply % 2 === 0) === (side === "white");
  if (chess.isCheckmate()) return isYourTurn ? "missed" : "mate";
  if (chess.isGameOver()) return goal === "win" ? "drawn" : "reached";
  if (!isYourTurn || moves === 0) return null;
  if (wonFor >= WON_FOR) return "resigned";
  const isTime = {
    opening: moves >= LENGTH || !isOpening(fen),
    middlegame: moves >= LENGTH,
    hold: moves >= HELD_FOR,
    win: false,
  };
  if (!isTime[goal]) return null;
  return chance >= TARGETS[goal] ? "reached" : "missed";
}
