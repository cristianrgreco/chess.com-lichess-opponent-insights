import { Chess } from "chess.js";
import { explainTry } from "@insights/analysis.js";
import { toMove } from "@insights/board.js";
import { isMine } from "@insights/game.js";
import { replay, untilQuiet } from "./lines.js";
import { isFair, missesSomething, toneOfMark } from "./moments.js";
import { goesOn, isPlayedMove, isYourPiece, judge, markMove, placeOf, playableMoves, showQuiz } from "./puzzle.js";

const FOLLOWING_MOVES = 4;
const ABOUT_ANOTHER_MOVE = ["better", "shouldCastle", "wrongRecapture", "lostAdvantage", "gainsTime", "betterDefence"];
const CHECKING = { status: "checking" };

export const isAboutTheTry = (moment) =>
  !isFair(moment) && !missesSomething(moment) && !ABOUT_ANOTHER_MOVE.includes(moment.reason.kind);

const askedAt = ({ question }) => (question ? question.step * 2 : 0);

const followingOf = ({ tried, answers }) => answers.get(tried.at(-1))?.following ?? [];
export function stepOf(view) {
  if (view.mode === "try") return view.step * 2;
  return view.mode === "game" ? 0 : view.step;
}

export function pathOf(view) {
  if (view.mode === "line") return view.line.moves;
  if (view.mode === "try") return replay(view.quiz.fen, view.quiz.line.slice(0, view.step * 2));
  return view.mode === "whatIf" ? [...view.tried, ...followingOf(view)] : [];
}

function baseOf(game, view) {
  if (view.mode === "line") return { ply: view.line.start, fen: view.line.fen };
  if (view.mode === "try") return { ply: view.quiz.ply, fen: view.quiz.fen };
  return view.mode === "whatIf" ? view.base : { ply: view.position, fen: game.positions[view.position] };
}

export const fenShown = (game, view) => pathOf(view)[stepOf(view) - 1]?.fen ?? baseOf(game, view).fen;

export function triedShown(view) {
  const index = Math.min(view.step, view.tried.length) - 1;
  const move = view.tried[index];
  return { index, move, ply: view.base.ply + index, answer: view.answers.get(move) ?? null };
}

export const backToGame = (view) => ({ mode: "game", ...placeOf(view), home: undefined });
export const homeOf = (view) => view.home ?? { ...backToGame(view), position: view.leftAt ?? view.position };
export const walkTo = (view, step) =>
  step <= askedAt(view) ? view.from : { ...view, step, picked: null, answered: null, isWalked: true };

export function questionFor(game, view, findQuestion) {
  if (view.mode === "try") return { ...view, picked: null, answered: null };
  if (view.mode === "whatIf") return view.question;
  const found = stepOf(view) === 0 && findQuestion(fenShown(game, view));
  return found ? askQuestion(found, homeOf(view)) : null;
}

export const askQuestion = ({ quiz, ...place }, home) => showQuiz({ ...place, position: home.position, home }, quiz);

export function findLateQuestion({ base, tried, question, home }, findLate) {
  const finding = question || tried.length > 1 ? null : findLate(base.fen);
  return finding && finding.then((found) => found && askQuestion(found, home));
}

export const isAnsweringQuestion = ({ question, tried }) =>
  question !== null && tried.length - 1 === askedAt({ question });

export function judgedTry(view) {
  const { mode, question } = view;
  if (mode !== "whatIf" || !question) return null;
  const { index, move, answer } = triedShown(view);
  const verdict = index === askedAt(view) ? judge(question, move, answer?.moment) : null;
  if (!verdict) return null;
  const { quiz, step, fen } = question;
  const attempt = { move, ...verdict, goesOn: goesOn(question, move), reply: answer?.following?.[0]?.san ?? null };
  return { quiz, step, fen, attempt };
}

export function isSolved(view) {
  const { attempt } = judgedTry(view) ?? {};
  return Boolean(attempt?.isGood) && !attempt.goesOn;
}

export const toldOf = (view) => (view.picked && view.answered) || view;

function beforeLastMove(view) {
  if (view.mode === "whatIf") return walkTo(view, view.step - 1);
  if (view.mode === "try") return null;
  if (view.mode === "line") return view.step > 0 ? { ...view, step: view.step - 1, isWalked: true } : null;
  return view.position > 0 ? { ...backToGame(view), position: view.position - 1 } : null;
}

function findRetry(game, view, square) {
  const fen = fenShown(game, view);
  const piece = new Chess(fen).get(square);
  const before = piece && !isYourPiece(fen, square) ? beforeLastMove(view) : null;
  if (!before) return null;
  const { uci } = pathOf(view)[stepOf(view) - 1] ?? game.moves[view.position - 1];
  const picked = square === uci.slice(2, 4) ? uci.slice(0, 2) : square;
  if (!isYourPiece(fenShown(game, before), picked)) return null;
  const answered = view.mode === "whatIf" ? view : null;
  return before.mode === "game"
    ? { ...before, picked, answered, leftAt: view.position }
    : { ...before, picked, answered };
}

export const canPick = (game, view, square) =>
  isYourPiece(fenShown(game, view), square) || (!view.picked && findRetry(game, view, square) !== null);

const letGo = (view) => view.answered ?? { ...view, picked: null };

export function pickPiece(game, view, square) {
  if (isYourPiece(fenShown(game, view), square)) {
    return square === view.picked ? letGo(view) : { ...view, picked: square, isWalked: true };
  }
  return (!view.picked && findRetry(game, view, square)) || letGo(view);
}

export const findMove = (game, view, square) =>
  view.picked ? playableMoves(fenShown(game, view), view.picked).find(({ to }) => to === square) : undefined;

export function startWhatIf(game, view, move, question = null) {
  const home = homeOf(view);
  const isGoingOn = view.mode === "whatIf";
  const tried = [...pathOf(view).slice(0, stepOf(view)), move];
  const leaving = view.mode === "line" ? { ...view, step: 0, picked: null, isWalked: true } : backToGame(view);
  return {
    mode: "whatIf",
    ...placeOf(question ?? view),
    position: home.position,
    home,
    question,
    from: isGoingOn ? view.from : view.mode === "try" ? question : leaving,
    base: baseOf(game, view),
    tried,
    answers: new Map(isGoingOn ? view.answers : []).set(move, CHECKING),
    step: tried.length,
    picked: null,
    isPlayed: false,
    isWalked: true,
  };
}

function changeTry(view, move, change) {
  const known = view?.mode === "whatIf" && view.tried.includes(move) ? change(view) : view;
  return known?.answered ? { ...known, answered: changeTry(known.answered, move, change) } : known;
}

export const withAnswer = (view, move, answer) =>
  changeTry(view, move, (known) => ({ ...known, answers: new Map(known.answers).set(move, answer) }));

export const withQuestion = (view, move, question) =>
  changeTry(view, move, (known) => ({ ...known, ...placeOf(question), question }));

export function playFollowing(view, isStill) {
  const step = isStill ? pathOf(view).length : view.tried.length;
  return { ...view, step, picked: null, isPlayed: true, isWalked: isStill };
}

export async function answerWhatIf(engine, game, asked, move) {
  const { base, tried } = asked;
  const index = tried.indexOf(move);
  const ply = base.ply + index;
  const fen = tried[index - 1]?.fen ?? base.fen;
  const { line, ...found } = await explainTry(engine, { fen, move, mine: isMine(game, ply) });
  const chess = new Chess(move.fen);
  const sans = line.map((uci) => chess.move(toMove(uci)).san);
  const { question } = asked;
  const isAnswer = index === askedAt(asked) && Boolean(question);
  const before = (isAnswer ? question.quiz.top : null) ?? found.before;
  const after = (isAnswer && isPlayedMove(question, move) ? question.quiz.after : null) ?? found.after;
  const next = isAnswer && goesOn(question, move) ? question.quiz.line.slice(question.step * 2 + 1) : sans;
  return {
    status: "answered",
    moment: { ply, ...found, before, after },
    following: replay(move.fen, untilQuiet(next, FOLLOWING_MOVES)),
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

const toneOfTry = (moment) => (moment.mine && moment.isEnginesChoice ? "good" : toneOfMark(moment));

export function describeWhatIfBoard(game, view) {
  const { answer } = triedShown(view);
  const moment = view.step <= view.tried.length ? answer?.moment : null;
  const reply = moment && !view.picked && answer.following[0];
  const last = pathOf(view)[view.step - 1];
  const judged = view.step <= view.tried.length && !view.picked ? judgedTry(view) : null;
  const isGood = judged?.attempt.isGood;
  const tone = moment ? toneOfTry(moment) : "on";
  return {
    fen: fenShown(game, view),
    marks: markMove(last.uci, judged ? (isGood ? "good" : "bad") : tone),
    arrows: reply ? [{ uci: reply.uci, tone: "plain" }] : [],
    verdict: judged ? { square: last.uci.slice(2, 4), isGood } : null,
    momentPly: null,
    ...describePicked(game, view),
  };
}
