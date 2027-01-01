import { Chess } from "chess.js";
import { toUci } from "@insights/board.js";
import { replay } from "./lines.js";

const GOOD_ENOUGH = 75;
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
const isPlayedOut = ({ quiz, step }) => step * 2 + 1 >= quiz.line.length;
const isOnLine = ({ quiz, step }, { san }) => san === quiz.line[step * 2];

export const showQuiz = ({ selected, position }, quiz) => ({ mode: "try", selected, position, ...startPuzzle(quiz) });

export const goesOn = (question, move) => isOnLine(question, move) && !isPlayedOut(question);

export const playOnLine = (question, move) => ({
  ...question,
  picked: null,
  isShown: false,
  attempt: { move, chance: question.quiz.top, reply: question.quiz.line[question.step * 2 + 1] },
});

export function judge(question, move, moment) {
  const { quiz } = question;
  if (quiz.isMate) return { isGood: givesMate(move.san), chance: null };
  if (isOnLine(question, move)) return { isGood: true, isOnLine: true, chance: quiz.top };
  if (!moment) return null;
  const chance = moment.after;
  return { isGood: chance >= (quiz.top ?? moment.before) - CLOSE_ENOUGH || chance >= GOOD_ENOUGH, chance };
}

export const hasBetterMove = ({ quiz, step, attempt }) =>
  attempt.isGood &&
  quiz.top !== undefined &&
  attempt.chance !== null &&
  attempt.move.san !== expectedMove({ quiz, step }) &&
  attempt.chance < quiz.top - CLEARLY_LESS;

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
  return {
    fen: attempt.move.fen,
    marks: markMove(attempt.move.uci, "good"),
    verdict: { square: attempt.move.uci.slice(2, 4), isGood: true },
  };
}

export function describeLineBoard({ line, step }) {
  const move = line.moves[step - 1];
  return { fen: move?.fen ?? line.fen, marks: move ? markMove(move.uci, line.tone) : {} };
}
