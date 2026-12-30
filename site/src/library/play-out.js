import { Chess } from "chess.js";
import { STRONGEST, WEAKEST } from "@/library/opponent.js";
import { lasting } from "@/storage/browser-storage.js";

const WON = 95;
const LOST = 10;
const WON_FOR = 5;
const LOST_FOR = 3;
const WINNING = 70;
const HARDER_BY = 50;
const ROUNDED_TO = 50;
const DONE = "played-out";

export const GOALS = {
  opening: { moves: 8, chance: 50 },
  stay: { moves: 10, chance: 70 },
  ahead: { moves: 10, chance: 60 },
  win: { moves: Infinity, chance: WON },
  hold: { moves: 15, chance: 35 },
};

export function goalOf({ part, before }) {
  if (part === "opening") return "opening";
  if (part === "middlegame") return before >= WINNING ? "stay" : "ahead";
  return before >= WINNING ? "win" : "hold";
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
  if (chess.isGameOver()) return goal === "win" ? "drawn" : "reached";
  if (!isYourTurn || moves === 0) return null;
  if (wonFor >= WON_FOR) return "resigned";
  if (lostFor >= LOST_FOR) return "missed";
  if (moves < GOALS[goal].moves) return null;
  return chance >= GOALS[goal].chance ? "reached" : "missed";
}

export const readDone = () => new Set(lasting.readJson(DONE, []));
export const markDone = (key) => lasting.saveJson(DONE, [...readDone().add(key)]);
