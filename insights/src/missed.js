import { Chess } from "chess.js";
import { materialBalance, moveNumber, opposite, PIECE_VALUES, piecesOf, toMove, toUci } from "./board.js";

const MINOR_PIECE = 3;
const CLEAR_GAIN = 5;
const CERTAIN_GAIN = 99;
const PROMOTION_GAIN = 8;
const SMALLEST_OUTCOME = 2;
const ALREADY_AHEAD = 3;
const ALREADY_LOST = -6;
const KING_VALUE = 100;

const valueOf = (piece) => (piece === "k" ? KING_VALUE : PIECE_VALUES[piece]);
const isMate = (san) => san.endsWith("#");
const isCheck = (san) => san.includes("+");

export function findMissedChances(game) {
  const chess = new Chess();
  const missed = [];
  for (const move of game.moves) {
    const chance = isMate(move.san) ? null : (findMate(chess) ?? findFreePiece(chess, move));
    if (chance) {
      missed.push({ ...chance, ply: move.ply, mine: move.mine, played: move.san, number: moveNumber(move.ply) });
    }
    chess.move(toMove(move.uci));
  }
  return missed;
}

const findMate = (chess) => (chess.moves().some(isMate) ? { type: "mate" } : null);

function findFreePiece(chess, played) {
  const [best] = targetsOf(chess, MINOR_PIECE)
    .flatMap(({ square, type }) =>
      legalCaptures(chess, square).map((capture) => ({
        ...capture,
        square,
        piece: type,
        gain: after(chess, capture, () => valueOf(type) - bestExchange(chess, square)),
      })),
    )
    .filter(({ gain }) => gain >= MINOR_PIECE)
    .toSorted((a, b) => b.gain - a.gain || valueOf(b.piece) - valueOf(a.piece))
    .filter((capture) => !after(chess, capture, () => chess.moves().some(isMate)));
  if (!best || isAsGood(chess, played, best)) return null;
  if (best.piece !== "q" && !isClearCut(chess, best, played)) return null;

  const { from, square, piece, by } = best;
  return { type: "piece", best: `${from}${square}`, by, piece, square };
}

function isAsGood(chess, played, best) {
  const move = toMove(played.uci);
  const taken = played.captured ? valueOf(played.captured) : 0;
  const gain = after(chess, move, () => taken - bestExchange(chess, move.to));
  if (gain >= best.gain - 1) return true;

  const outcome = after(chess, best, () => valueOf(best.piece) - biggestThreat(chess));
  const playedOutcome = after(chess, move, () => taken + (move.promotion ? PROMOTION_GAIN : 0) - biggestThreat(chess));
  return outcome < SMALLEST_OUTCOME || outcome - playedOutcome < MINOR_PIECE;
}

function isClearCut(chess, best, played) {
  const balance = materialBalance(chess.fen(), chess.turn());
  const isQuiet = !played.captured && !isCheck(played.san);
  const isDefended = () => after(chess, best, () => legalCaptures(chess, best.square).length > 0);
  return isQuiet && balance <= ALREADY_AHEAD && balance >= ALREADY_LOST && (best.gain >= CLEAR_GAIN || !isDefended());
}

function after(chess, move, read) {
  chess.move({ from: move.from, to: move.to ?? move.square, promotion: move.promotion ?? "q" });
  const value = read();
  chess.undo();
  return value;
}

export function findTemptingCapture(fen) {
  const chess = new Chess(fen);
  const [best] = chess
    .moves({ verbose: true })
    .filter(({ captured, promotion }) => captured && (!promotion || promotion === "q"))
    .map((move) => ({ ...move, gain: after(chess, move, () => valueOf(move.captured) - bestExchange(chess, move.to)) }))
    .filter(({ gain }) => gain > 0)
    .toSorted((a, b) => b.gain - a.gain);
  return best ? { san: best.san, uci: toUci(best), fen: best.after } : null;
}

const targetsOf = (chess, smallestValue) =>
  piecesOf(chess).filter(
    ({ color, type, square }) =>
      color === opposite(chess.turn()) &&
      type !== "k" &&
      valueOf(type) >= smallestValue &&
      chess.isAttacked(square, chess.turn()),
  );

function legalCaptures(chess, square) {
  return chess
    .attackers(square, chess.turn())
    .filter((from) => isLegal(chess, from, square))
    .map((from) => ({ from, square, by: chess.get(from).type }));
}

function isLegal(chess, from, to) {
  try {
    chess.move({ from, to, promotion: "q" });
  } catch {
    return false;
  }
  chess.undo();
  return true;
}

function bestExchange(chess, square) {
  const target = chess.get(square);
  if (target.type === "k") return 0;
  const cheapest = chess
    .attackers(square, chess.turn())
    .toSorted((a, b) => valueOf(chess.get(a).type) - valueOf(chess.get(b).type))
    .find((from) => isLegal(chess, from, square));
  if (!cheapest) return 0;
  const gain = after(chess, { from: cheapest, square }, () => valueOf(target.type) - bestExchange(chess, square));
  return Math.max(0, gain);
}

function biggestThreat(chess) {
  const moves = chess.moves();
  if (moves.some(isMate)) return CERTAIN_GAIN;
  const promotion = moves.some((san) => san.includes("=")) ? PROMOTION_GAIN : 0;
  return Math.max(promotion, ...targetsOf(chess, 1).map(({ square }) => bestExchange(chess, square)));
}
