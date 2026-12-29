import { Chess } from "chess.js";
import { evaluatePosition, NODES } from "@insights/analysis.js";
import { toMove, toUci } from "@insights/board.js";
import { winningChance } from "@insights/chances.js";
import { findTemptingCapture } from "@insights/missed.js";
import { answerOf, answerPlyOf, isAboutBetterMove, missesSomething } from "./moments.js";
import { REASONS } from "./reasons.js";

const BEST_MOVES = { plain: 3, middle: 3, strong: 7 };
const REPLIES = { plain: 3, middle: 3, strong: 5 };
const LONGEST_LINE = 14;
const ANSWER_LENGTH = 3;
const NEXT_MOVES = 4;

export function replay(fen, moves) {
  const chess = new Chess(fen);
  return moves.map((san) => {
    const move = chess.move(san);
    return { san: move.san, uci: toUci(move), fen: chess.fen() };
  });
}

export function pliesToTheEnd({ kind, within, moves }) {
  if (kind.endsWith("Mate")) return moves * 2 - 1;
  return REASONS[kind].winsLater ? within : 1;
}

const pliesToThePoint = (reason) => (reason.kind.endsWith("Sacrifice") ? reason.within + 1 : pliesToTheEnd(reason));

export function untilQuiet(moves, least) {
  let length = Math.min(least, moves.length);
  while (length < Math.min(moves.length, LONGEST_LINE) && moves[length].includes("x")) length++;
  return moves.slice(0, length);
}

export function bestLineOf(game, { level }, moment, step = 0) {
  const { before, after, reason } = moment;
  const start = answerPlyOf(moment);
  const played = step * 2;
  const least = Math.max(BEST_MOVES[level] + played, pliesToThePoint(reason));
  const moves = replay(game.positions[start], untilQuiet(answerOf(moment), least));
  return {
    kind: "best",
    start: start + played,
    fen: moves[played - 1]?.fen ?? game.positions[start],
    moves: moves.slice(played),
    chance: isAboutBetterMove(moment) ? before : after,
    tone: "good",
  };
}

export function replyLineOf(game, { level }, moment) {
  const { ply, mine, after, reason } = moment;
  if (!mine || missesSomething(moment) || !reason.replyMoves.length) return null;
  const start = ply + 1;
  const fen = game.positions[start];
  const moves = untilQuiet(reason.replyMoves, Math.max(REPLIES[level], pliesToThePoint(reason)));
  return { kind: "reply", start, fen, moves: replay(fen, moves), chance: after, tone: "bad" };
}

export async function askForLine(engine, game, { level }, { ply }) {
  const fen = game.positions[ply];
  const evaluation = await evaluatePosition(engine, fen, NODES.reason);
  const moves = toSans(fen, evaluation.pv.slice(0, BEST_MOVES[level]));
  return { kind: "best", start: ply, fen, moves: replay(fen, moves), chance: winningChance(evaluation), tone: "good" };
}

function toSans(fen, pv) {
  const chess = new Chess(fen);
  return pv.map((uci) => chess.move(toMove(uci)).san);
}

async function askWhatFollows(engine, fen, least) {
  const evaluation = await evaluatePosition(engine, fen, NODES.recheck);
  return { moves: untilQuiet(toSans(fen, evaluation.pv), least), chance: winningChance(evaluation) };
}

const capturedOn = (san) => san?.match(/x([a-h][1-8])/)?.[1] ?? null;

export function findObjection(start, fen, move, reply) {
  const tempting = findTemptingCapture(move.fen);
  if (!tempting || new Chess(tempting.fen).isGameOver()) return null;
  const isAnswered = tempting.san === reply || capturedOn(tempting.san) === capturedOn(reply);
  return isAnswered ? null : { start, fen, move, tempting };
}

export async function answerObjection(engine, { start, fen, move, tempting }) {
  const { moves, chance } = await askWhatFollows(engine, tempting.fen, ANSWER_LENGTH);
  return {
    kind: "whatIf",
    start,
    fen,
    moves: replay(fen, [move.san, tempting.san, ...moves]),
    chance,
    tone: "good",
  };
}

export async function continueFrom(engine, { quiz, step, fen, attempt: { move } }) {
  const { moves, chance } = await askWhatFollows(engine, move.fen, NEXT_MOVES);
  return {
    kind: "next",
    start: quiz.ply + step * 2,
    fen,
    moves: replay(fen, [move.san, ...moves]),
    chance: 100 - chance,
    tone: "good",
  };
}
