import { Chess } from "chess.js";
import { withinReach } from "@/library/opponent.js";

const DRAW = 50;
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

export const opponentRating = (site, rating, wins = 0) =>
  withinReach(site, Math.round((rating + HARDER_BY + wins * 2 * HARDER_BY) / ROUNDED_TO) * ROUNDED_TO);

export const countDecided = ({ wonFor, lostFor }, chance) => ({
  wonFor: chance >= WON ? wonFor + 1 : 0,
  lostFor: chance < LOST ? lostFor + 1 : 0,
});

const TIMES_FOR_A_DRAW = 3;

export const placeOf = (fen) => fen.split(" ").slice(0, 4).join(" ");

const isRepeated = (fen, path) =>
  path.filter((earlier) => placeOf(earlier.fen) === placeOf(fen)).length + 1 >= TIMES_FOR_A_DRAW;

const isDrawn = (chess, path) => chess.isGameOver() || isRepeated(chess.fen(), path);

export const positionWithPath = ({ fen, path }) =>
  path.length === 0 ? fen : `${path[0].fen} moves ${path.map(({ uci }) => uci).join(" ")}`;

export function chanceWhenOver(chess, path) {
  if (chess.isCheckmate()) return 0;
  return isDrawn(chess, path) ? DRAW : null;
}

export function endOf({ fen, path, ply, wonFor, lostFor, moves, chance }, side, goal) {
  const chess = new Chess(fen);
  const isYourTurn = (ply % 2 === 0) === (side === "white");
  if (chess.isCheckmate()) return isYourTurn ? "missed" : "mate";
  if (isDrawn(chess, path)) return goal.chance <= DRAW ? "reached" : "drawn";
  if (!isYourTurn || moves === 0) return null;
  if (wonFor >= WON_FOR) return "resigned";
  if (lostFor >= LOST_FOR) return "missed";
  if (moves < goal.moves) return null;
  return Math.round(chance) >= goal.chance ? "reached" : "missed";
}

const GOOD_ENDS = ["mate", "resigned", "reached"];
export const isGoodEnd = (end) => GOOD_ENDS.includes(end);
