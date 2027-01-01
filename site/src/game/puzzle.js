import { Chess } from "chess.js";
import { evaluatePosition, NODES } from "@insights/analysis.js";
import { toMove, toUci } from "@insights/board.js";
import { winningChance } from "@insights/chances.js";
import { replay } from "./lines.js";

const GOOD_ENOUGH = 75;
const STILL_WINNING = 70;
const CLOSE_ENOUGH = 10;
const CLEARLY_LESS = 5;

export const startPuzzle = (quiz) => ({
  quiz,
  step: 0,
  fen: quiz.fen,
  answer: null,
  picked: null,
  attempt: null,
  isShown: false,
});

export const isYourPiece = (fen, square) => new Chess(fen).get(square)?.color === fen.split(" ")[1];

export const givesMate = (san) => san.endsWith("#");

export function playableMoves(fen, square) {
  const moves = new Chess(fen).moves({ ...(square && { square }), verbose: true });
  return moves
    .filter((move) => !move.promotion || move.promotion === promotionOf(moves, move))
    .map((move) => ({ to: move.to, san: move.san, uci: toUci(move), fen: move.after }));
}

function promotionOf(moves, { from, to }) {
  const mates = moves.filter((move) => move.from === from && move.to === to && givesMate(move.san));
  const isOnlyMateWithAKnight = mates.length === 1 && mates[0].promotion === "n";
  return isOnlyMateWithAKnight ? "n" : "q";
}

export const expectedMove = ({ quiz, step }) => quiz.line[step * 2] ?? quiz.answer ?? null;
export const isPlayedOut = ({ quiz, step }) => step * 2 + 1 >= quiz.line.length;
export const isSolved = (view) => Boolean(view.attempt?.isGood) && (!view.attempt.isOnLine || isPlayedOut(view));

export const hasBetterMove = (view) =>
  Boolean(view.attempt?.isGood) &&
  view.quiz.top !== undefined &&
  view.attempt.move.san !== expectedMove(view) &&
  view.attempt.chance < view.quiz.top - CLEARLY_LESS;

export const canContinueFrom = ({ attempt, quiz }) =>
  Boolean(attempt?.isGood) &&
  !quiz.isMate &&
  !new Chess(attempt.move.fen).isGameOver() &&
  (!attempt.isOnLine || quiz.line.length === 1);

export function judgeOnLine({ quiz, step }, { san }) {
  if (san !== quiz.line[step * 2]) return null;
  return { isGood: true, isOnLine: true, chance: quiz.top, reply: quiz.line[step * 2 + 1] ?? null };
}

export async function judge(engine, game, quiz, { san, fen }) {
  if (quiz.isMate) return { isGood: givesMate(san), chance: null, reply: null };
  const top = quiz.top ?? winningChance(await evaluatePosition(engine, game.positions[quiz.ply], NODES.recheck));
  const evaluation = await evaluatePosition(engine, fen, NODES.recheck);
  const chance = 100 - winningChance(evaluation);
  const [replyUci = null] = evaluation.pv;
  return {
    isGood: chance >= top - CLOSE_ENOUGH || chance >= (quiz.isSafeMove ? STILL_WINNING : GOOD_ENOUGH),
    chance,
    reply: replyUci && new Chess(fen).move(toMove(replyUci)).san,
    replyUci,
  };
}

export function playAnswer(view) {
  const [answer] = replay(view.attempt.move.fen, [view.attempt.reply]);
  return { ...view, step: view.step + 1, fen: answer.fen, answer, picked: null, attempt: null, isShown: false };
}

export const markMove = (uci, tone) => ({ [uci.slice(0, 2)]: tone, [uci.slice(2, 4)]: tone });

function uciOf(fen, san) {
  const move = san && new Chess(fen).moves({ verbose: true }).find((legal) => legal.san === san);
  return move ? move.from + move.to : null;
}

export function describePuzzleBoard(view) {
  const { fen, quiz, answer, picked, attempt, isShown } = view;
  if (!attempt) {
    const targets = picked ? playableMoves(fen, picked).map(({ to }) => to) : [];
    const last = answer?.uci ?? quiz.last;
    const shown = isShown && uciOf(fen, expectedMove(view));
    return {
      fen,
      marks: last ? markMove(last, "on") : {},
      picked,
      targets,
      arrows: shown ? [{ uci: shown, tone: "good" }] : [],
    };
  }
  const { move, status, isGood, replyUci } = attempt;
  const tone = status === "judged" ? (isGood ? "good" : "bad") : "on";
  return {
    fen: move.fen,
    marks: markMove(move.uci, tone),
    arrows: replyUci && !isGood ? [{ uci: replyUci, tone: "bad" }] : [],
    verdict: status === "judged" ? { square: move.uci.slice(2, 4), isGood } : null,
  };
}

export function describeLineBoard({ line, step }) {
  const move = line.moves[step - 1];
  return { fen: move?.fen ?? line.fen, marks: move ? markMove(move.uci, line.tone) : {} };
}
