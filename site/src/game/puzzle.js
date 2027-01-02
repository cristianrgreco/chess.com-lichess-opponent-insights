import { Chess } from "chess.js";
import { toUci } from "@insights/board.js";
import { replay } from "./lines.js";

const GOOD_ENOUGH = 75;
const STILL_WINNING = 70;
export const CLOSE_ENOUGH = 10;
const CLEARLY_LESS = 5;

export const startPuzzle = (quiz) => ({
  quiz,
  step: 0,
  fen: quiz.fen,
  answer: null,
  picked: null,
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
const isPlayedOut = ({ quiz, step }) => step * 2 + 1 >= quiz.line.length;
const isOnLine = ({ quiz, step }, { san }) => san === quiz.line[step * 2];

export const placeOf = ({ selected, position, avoiding, isStepped, home }) => ({
  selected,
  position,
  avoiding,
  isStepped,
  home,
});

export const showQuiz = (view, quiz) => ({ mode: "try", ...placeOf(view), ...startPuzzle(quiz) });

export const goesOn = (question, move) => isOnLine(question, move) && !isPlayedOut(question);

export const isPlayedMove = ({ quiz, step }, { san }) => step === 0 && san === quiz.played;
const isInTheGame = ({ quiz, step }, { san }) => step === 0 && san === quiz.inTheGame?.san;

export function judge(question, move, moment) {
  const { quiz } = question;
  if (quiz.isMate) return { isGood: givesMate(move.san), chance: null };
  if (isOnLine(question, move)) return { isGood: true, isOnLine: true, chance: quiz.top };
  if (!moment) return null;
  const chance = isInTheGame(question, move) ? quiz.inTheGame.chance : moment.after;
  if (isPlayedMove(question, move)) return { isGood: false, chance };
  const isCloseToBest = chance >= (quiz.top ?? moment.before) - CLOSE_ENOUGH;
  const enough = Math.max(quiz.isSafeMove ? STILL_WINNING : GOOD_ENOUGH, quiz.after ?? 0);
  return { isGood: isCloseToBest || chance >= enough, chance };
}

export const hasBetterMove = ({ quiz, step, attempt }) =>
  attempt.isGood &&
  quiz.top !== undefined &&
  attempt.chance !== null &&
  attempt.move.san !== expectedMove({ quiz, step }) &&
  attempt.chance < quiz.top - CLEARLY_LESS;

export const nextReplyOf = ({ quiz, step }) => quiz.line[step * 2 + 1];

export function askNext({ quiz, step, ...question }, move) {
  const [answer] = replay(move.fen, [nextReplyOf({ quiz, step })]);
  return { ...question, quiz, step: step + 1, fen: answer.fen, answer, picked: null, isShown: false };
}

export const markMove = (uci, tone) => ({ [uci.slice(0, 2)]: tone, [uci.slice(2, 4)]: tone });

function uciOf(fen, san) {
  const move = san && new Chess(fen).moves({ verbose: true }).find((legal) => legal.san === san);
  return move ? move.from + move.to : null;
}

export function describePuzzleBoard({ fen, quiz, step, answer, picked, isShown }) {
  const last = answer?.uci ?? quiz.last;
  const shown = isShown && uciOf(fen, expectedMove({ quiz, step }));
  return {
    fen,
    marks: last ? markMove(last, "on") : {},
    picked,
    targets: picked ? playableMoves(fen, picked).map(({ to }) => to) : [],
    arrows: shown ? [{ uci: shown, tone: "good" }] : [],
  };
}

export function describeLineBoard({ line, step }) {
  const move = line.moves[step - 1];
  return { fen: move?.fen ?? line.fen, marks: move ? markMove(move.uci, line.tone) : {} };
}
