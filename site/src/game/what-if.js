import { Chess } from "chess.js";
import { explainTry } from "@insights/analysis.js";
import { toMove } from "@insights/board.js";
import { isMine } from "@insights/game.js";
import { replay, untilQuiet } from "./lines.js";
import { isFair, missesSomething, toneOfMark } from "./moments.js";
import { isYourPiece, markMove, playableMoves } from "./puzzle.js";

const FOLLOWING_MOVES = 4;
const ABOUT_ANOTHER_MOVE = [
  "better",
  "shouldCastle",
  "wrongRecapture",
  "lostAdvantage",
  "gainsTime",
  "betterDefence",
  "ignoredMateThreat",
];
const CHECKING = { status: "checking" };

export const isAboutTheTry = (moment) =>
  !isFair(moment) && !missesSomething(moment) && !ABOUT_ANOTHER_MOVE.includes(moment.reason.kind);

export const isEnginesChoice = (moment) => moment.isEnginesChoice && !isAboutTheTry(moment);

export const canTry = ({ mode }) => ["game", "line", "whatIf"].includes(mode);

const followingOf = ({ tried, answers }) => answers.get(tried.at(-1))?.following ?? [];
const stepOf = (view) => (view.mode === "game" ? 0 : view.step);

export function pathOf(view) {
  if (view.mode === "line") return view.line.moves;
  return view.mode === "whatIf" ? [...view.tried, ...followingOf(view)] : [];
}

function baseOf(game, view) {
  if (view.mode === "line") return { ply: view.line.start, fen: view.line.fen };
  return view.mode === "whatIf" ? view.base : { ply: view.position, fen: game.positions[view.position] };
}

export const fenShown = (game, view) => pathOf(view)[stepOf(view) - 1]?.fen ?? baseOf(game, view).fen;

export function triedShown(view) {
  const index = Math.min(view.step, view.tried.length) - 1;
  const move = view.tried[index];
  return { index, move, ply: view.base.ply + index, answer: view.answers.get(move) ?? null };
}

export const backToGame = ({ selected, position }) => ({ mode: "game", selected, position });
export const walkTo = (view, step) => (step === 0 ? view.from : { ...view, step, picked: null, isWalked: true });

function beforeLastMove(view) {
  if (view.mode === "whatIf") return walkTo(view, view.step - 1);
  if (view.mode === "line") return view.step > 0 ? { ...view, step: view.step - 1, isWalked: true } : null;
  return view.position > 0 ? { mode: "game", selected: view.selected, position: view.position - 1 } : null;
}

function findRetry(game, view, square) {
  const fen = fenShown(game, view);
  const piece = new Chess(fen).get(square);
  const before = piece && !isYourPiece(fen, square) ? beforeLastMove(view) : null;
  if (!before) return null;
  const { uci } = pathOf(view)[stepOf(view) - 1] ?? game.moves[view.position - 1];
  const picked = square === uci.slice(2, 4) ? uci.slice(0, 2) : square;
  if (!isYourPiece(fenShown(game, before), picked)) return null;
  return before.mode === "game" ? { ...before, picked, leftAt: view.position } : { ...before, picked };
}

export const canPick = (game, view, square) =>
  isYourPiece(fenShown(game, view), square) || (!view.picked && findRetry(game, view, square) !== null);

export function pickPiece(game, view, square) {
  if (isYourPiece(fenShown(game, view), square)) {
    return { ...view, picked: square === view.picked ? null : square, isWalked: true };
  }
  return (!view.picked && findRetry(game, view, square)) || { ...view, picked: null };
}

export const findMove = (game, view, square) =>
  view.picked ? playableMoves(fenShown(game, view), view.picked).find(({ to }) => to === square) : undefined;

export function startWhatIf(game, view, move) {
  const { selected, position, leftAt = position } = view;
  const isGoingOn = view.mode === "whatIf";
  const tried = [...pathOf(view).slice(0, stepOf(view)), move];
  const leaving =
    view.mode === "line" ? { ...view, step: 0, picked: null, isWalked: true } : { mode: "game", selected, position };
  return {
    mode: "whatIf",
    selected,
    position: leftAt,
    from: isGoingOn ? view.from : leaving,
    base: baseOf(game, view),
    tried,
    answers: new Map(isGoingOn ? view.answers : []).set(move, CHECKING),
    step: tried.length,
    picked: null,
    isPlayed: false,
    isWalked: true,
  };
}

export const withAnswer = (view, move, answer) =>
  view?.mode === "whatIf" && view.tried.includes(move)
    ? { ...view, answers: new Map(view.answers).set(move, answer) }
    : view;

export function playFollowing(view, isStill) {
  const step = isStill ? pathOf(view).length : view.tried.length;
  return { ...view, step, picked: null, isPlayed: true, isWalked: isStill };
}

export async function answerWhatIf(engine, game, { base, tried }, move) {
  const index = tried.indexOf(move);
  const ply = base.ply + index;
  const fen = tried[index - 1]?.fen ?? base.fen;
  const { line, ...found } = await explainTry(engine, { fen, move, mine: isMine(game, ply) });
  const chess = new Chess(move.fen);
  const sans = line.map((uci) => chess.move(toMove(uci)).san);
  return {
    status: "answered",
    moment: { ply, ...found },
    following: replay(move.fen, untilQuiet(sans, FOLLOWING_MOVES)),
  };
}

export function branchOf(game, { base, tried }) {
  return {
    ...game,
    moves: [
      ...game.moves.slice(0, base.ply),
      ...tried.map((move, i) => ({ ...move, ply: base.ply + i, mine: isMine(game, base.ply + i), spent: null })),
    ],
    positions: [...game.positions.slice(0, base.ply), base.fen, ...tried.map(({ fen }) => fen)],
  };
}

export function chanceOfTry({ tried, answers, step }) {
  const known = tried.slice(0, step).findLast((move) => answers.get(move)?.moment);
  return known ? answers.get(known).moment.after : null;
}

export function describePicked(game, view) {
  const { picked = null } = view;
  const targets = picked ? playableMoves(fenShown(game, view), picked).map(({ to }) => to) : [];
  return { picked, targets };
}

const toneOfTry = (moment) => (moment.mine && isEnginesChoice(moment) ? "good" : toneOfMark(moment));

export function describeWhatIfBoard(game, view) {
  const { answer } = triedShown(view);
  const moment = view.step <= view.tried.length ? answer?.moment : null;
  const reply = moment && !view.picked && !isFair(moment) && answer.following[0];
  return {
    fen: fenShown(game, view),
    marks: markMove(pathOf(view)[view.step - 1].uci, moment ? toneOfTry(moment) : "on"),
    arrows: reply ? [{ uci: reply.uci, tone: moment.mine ? "bad" : "good" }] : [],
    momentPly: null,
    ...describePicked(game, view),
  };
}
