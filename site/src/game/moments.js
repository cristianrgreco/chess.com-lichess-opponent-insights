import { Chess } from "chess.js";
import { materialBalance, opposite, toMove, toUci } from "@insights/board.js";
import { winningChance } from "@insights/chances.js";
import { evaluatePosition, NODES } from "@insights/analysis.js";
import { isMine } from "@insights/game.js";
import { findTemptingCapture } from "@insights/missed.js";
import { LEVELS } from "@insights/story.js";
import { compareTrade } from "./material.js";

const GOOD_ENOUGH = 75;
const CLOSE_ENOUGH = 10;
const BEST_MOVES = { plain: 3, middle: 3, strong: 7 };
const REPLIES = { plain: 3, middle: 3, strong: 5 };
const STORIES_WITHOUT_A_MOVE = ["outOfTimeAhead", "resignedEven"];
const WINS_LATER = ["missesMaterial", "losesMaterial", "missesPromotion", "promotion"];
const LONGEST_LINE = 14;
const ANSWER_LENGTH = 3;
const NEXT_MOVES = 4;
const TWO_MOVE_WINS = ["fork", "trapped"];

export const isPlain = ({ level }) => level === LEVELS.plain;
export const turnOf = ({ moments }) => moments.find(({ isTurn }) => isTurn) ?? null;
export const isFound = (game, { ply, mine, reason }) => !mine && game.moves[ply + 1]?.uci === reason.replyUci;
export const isFair = ({ reason }) => reason.kind === "notAMistake";
export const toneOf = ({ before, after }) => (after >= before ? "good" : "bad");
const missesSomething = ({ kind }) => kind.startsWith("misses");

export function isMissedMate({ ply, reason }, { hook }) {
  const isHook = ["missedMate", "theyMissedMate"].includes(hook?.kind) && hook.ply === ply;
  return isHook || (reason.kind === "missesMate" && reason.moves === 1);
}

export const isSmall = ({ isTurn, isOnCard, reason }) => !isTurn && !isOnCard && reason.kind === "better";

export const isRepeatedByYourMiss = ({ ply, mine, isTurn, isOnCard, reason }, moments) =>
  !mine &&
  !isTurn &&
  !isOnCard &&
  moments.some((next) => next.ply === ply + 1 && missesSomething(next.reason) && next.reason.best === reason.reply);

export const openingMoment = ({ moments }) => moments.find(({ isOnCard }) => isOnCard) ?? null;

export function arrowOf(game, { ply, mine, reason }) {
  const uci = missesSomething(reason) ? reason.bestUci : reason.replyUci;
  if (!uci || isFair({ reason })) return null;
  const isStillThere = new Chess(game.positions[ply + 1]).get(uci.slice(0, 2))?.color === moverOf(ply, reason);
  if (!isStillThere) return null;
  return { uci, tone: missesSomething(reason) === mine ? "good" : "bad" };
}

const moverOf = (ply, reason) => {
  const mover = ply % 2 === 0 ? "w" : "b";
  return missesSomething(reason) ? mover : opposite(mover);
};

const pliesToThePoint = (reason) => (reason.kind.endsWith("Sacrifice") ? reason.within + 1 : pliesToTheEnd(reason));

function untilQuiet(moves, least) {
  let length = Math.min(least, moves.length);
  while (length < Math.min(moves.length, LONGEST_LINE) && moves[length].includes("x")) length++;
  return moves.slice(0, length);
}

const lastOfYours = (plies) => Math.ceil(plies / 2) * 2 - 1;
const pliesToTheEnd = ({ kind, within, moves }) => {
  if (kind.endsWith("Mate")) return moves * 2 - 1;
  return WINS_LATER.includes(kind) ? within : 1;
};

const PLAYABLE_WINS = [3, 5];
const REAL_WIN = 2;
const STAYS_WON = 4;

function pliesToAWin(fen, moves) {
  const chess = new Chess(fen);
  const you = chess.turn();
  const before = materialBalance(fen, you);
  const gains = moves.map((san) => materialBalance(chess.move(san).after, you) - before);
  const isWon = (plies) =>
    gains.length > plies + 1 && Math.min(...gains.slice(plies - 1, plies - 1 + STAYS_WON)) >= REAL_WIN;
  return isWon(1) ? 0 : (PLAYABLE_WINS.find(isWon) ?? 0);
}

function storyLineOf({ mine, reason }) {
  if (mine !== missesSomething(reason)) return [];
  const line = mine ? reason.bestMoves : reason.replyMoves;
  const isWonNextMove = TWO_MOVE_WINS.includes(reason.kind) && line[2]?.includes("x");
  const plies = isWonNextMove ? 3 : pliesToTheEnd(reason);
  return line.slice(0, lastOfYours(Math.min(plies, line.length)));
}

function winningLineOf(game, moment) {
  const { ply, mine, reason } = moment;
  if (!mine && missesSomething(reason)) return [];
  const told = storyLineOf(moment);
  if (told.length > 1) return told;
  const line = mine ? reason.bestMoves : reason.replyMoves;
  const later = line.slice(0, pliesToAWin(game.positions[mine ? ply : ply + 1], line));
  return later.length > 0 ? later : told;
}

export function quizOf(game, analysis, moment) {
  const quiz = findQuiz(game, analysis, moment);
  if (!quiz) return null;
  const end = quiz.line.length > 1 ? replay(quiz.fen, quiz.line).at(-1).fen : null;
  return {
    ...quiz,
    last: game.moves[quiz.ply - 1]?.uci ?? null,
    won: end && !quiz.wins.gain ? compareTrade(quiz.fen, end, game.side) : null,
  };
}

function findQuiz(game, analysis, moment) {
  const { story, chances } = analysis;
  if (!moment) {
    const ply = game.positions.length - 1;
    return STORIES_WITHOUT_A_MOVE.includes(story.kind) && isMine(game, ply)
      ? { ply, fen: game.positions[ply], line: [], isSafeMove: story.kind === "outOfTimeAhead" }
      : null;
  }
  if (isMissedMate(moment, analysis)) return moment.mine ? mateQuiz(game, moment.ply) : null;
  if (isFair(moment) || isFound(game, moment)) return null;
  const line = winningLineOf(game, moment);
  const { ply } = moment;
  if (moment.mine)
    return {
      ply,
      fen: game.positions[ply],
      line,
      answer: moment.reason.best,
      wins: moment.reason,
      top: moment.before,
      after: moment.after,
      played: game.moves[ply].san,
    };
  const isOver = moment.ply + 1 >= chances.length - 1 && new Chess(game.positions[moment.ply + 1]).isGameOver();
  return missesSomething(moment.reason) || isOver
    ? null
    : {
        ply: ply + 1,
        fen: game.positions[ply + 1],
        line,
        answer: moment.reason.reply,
        wins: moment.reason,
        top: moment.after,
        isReply: true,
      };
}

const swingOf = ({ before, after }) => Math.abs(after - before);

const WHOLE_GAME = "game";
export const insightKeyOf = (moment) => moment?.ply ?? WHOLE_GAME;

export function nextInsight(game, analysis, learned) {
  const { moments } = analysis;
  const positionOf = (moment) => findQuiz(game, analysis, moment)?.ply;
  const known = new Set(moments.filter(({ ply }) => learned.has(ply)).map(positionOf));
  return (
    moments
      .filter((moment) => !learned.has(moment.ply) && !isSmall(moment) && !isRepeatedByYourMiss(moment, moments))
      .filter((moment) => positionOf(moment) !== undefined && !known.has(positionOf(moment)))
      .toSorted((a, b) => swingOf(b) - swingOf(a))[0] ?? null
  );
}

export function isAllLearned(game, analysis, learned) {
  if (analysis.phase !== "complete" || nextInsight(game, analysis, learned)) return false;
  const isAboutWholeGame = turnOf(analysis) === null && findQuiz(game, analysis, null) !== null;
  return !isAboutWholeGame || learned.has(WHOLE_GAME);
}

export const mateQuiz = (game, ply) => ({
  ply,
  fen: game.positions[ply],
  line: [],
  isMate: true,
  played: game.moves[ply].san,
  answer: new Chess(game.positions[ply]).moves().find((san) => san.endsWith("#")),
});

export function replay(fen, moves) {
  const chess = new Chess(fen);
  return moves.map((san) => {
    const move = chess.move(san);
    return { san: move.san, uci: toUci(move), fen: chess.fen() };
  });
}

export function bestLineOf(game, { level }, { ply, mine, before, after, reason }) {
  const isYours = mine || missesSomething(reason);
  const start = isYours ? ply : ply + 1;
  const moves = untilQuiet(
    isYours ? reason.bestMoves : reason.replyMoves,
    Math.max(BEST_MOVES[level], pliesToThePoint(reason)),
  );
  return {
    kind: "best",
    start,
    fen: game.positions[start],
    moves: replay(game.positions[start], moves),
    chance: mine || !isYours ? (mine ? before : after) : before,
    tone: "good",
  };
}

export function replyLineOf(game, { level }, { ply, mine, after, reason }) {
  if (!mine || missesSomething(reason) || !reason.replyMoves.length) return null;
  const start = ply + 1;
  return {
    kind: "reply",
    start,
    fen: game.positions[start],
    moves: replay(
      game.positions[start],
      untilQuiet(reason.replyMoves, Math.max(REPLIES[level], pliesToThePoint(reason))),
    ),
    chance: after,
    tone: "bad",
  };
}

const capturedOn = (san) => san?.match(/x([a-h][1-8])/)?.[1] ?? null;

export function findObjection(start, fen, move, reply) {
  const tempting = findTemptingCapture(move.fen);
  const isAnswered = !tempting || tempting.san === reply || capturedOn(tempting.san) === capturedOn(reply);
  return isAnswered ? null : { start, fen, move, tempting };
}

export async function answerObjection(engine, { start, fen, move, tempting }) {
  const evaluation = await evaluatePosition(engine, tempting.fen, NODES.recheck);
  const chess = new Chess(tempting.fen);
  const answers = untilQuiet(
    evaluation.pv.map((uci) => chess.move(toMove(uci)).san),
    ANSWER_LENGTH,
  );
  return {
    kind: "whatIf",
    start,
    fen,
    moves: replay(fen, [move.san, tempting.san, ...answers]),
    chance: winningChance(evaluation),
    tone: "good",
  };
}

export const canContinueFrom = ({ attempt, quiz }) =>
  Boolean(attempt?.isGood) &&
  !quiz.isMate &&
  !attempt.move.san.endsWith("#") &&
  (!attempt.isOnLine || quiz.line.length === 1);

export async function continueFrom(engine, { start, fen, move }) {
  const evaluation = await evaluatePosition(engine, move.fen, NODES.recheck);
  const chess = new Chess(move.fen);
  const next = untilQuiet(
    evaluation.pv.map((uci) => chess.move(toMove(uci)).san),
    NEXT_MOVES,
  );
  return {
    kind: "next",
    start,
    fen,
    moves: replay(fen, [move.san, ...next]),
    chance: 100 - winningChance(evaluation),
    tone: "good",
  };
}

export async function askForLine(engine, game, { level }, { ply }) {
  const fen = game.positions[ply];
  const evaluation = await evaluatePosition(engine, fen, NODES.reason);
  const chess = new Chess(fen);
  const moves = evaluation.pv.slice(0, BEST_MOVES[level]).map((uci) => chess.move(toMove(uci)).san);
  return {
    kind: "best",
    start: ply,
    fen,
    moves: replay(fen, moves),
    chance: winningChance(evaluation),
    tone: "good",
  };
}

export function movesFrom(fen, square) {
  return new Chess(fen)
    .moves({ square, verbose: true })
    .filter(({ promotion }) => !promotion || promotion === "q")
    .map((move) => ({ to: move.to, san: move.san, uci: toUci(move), fen: move.after }));
}

export const isYourPiece = (fen, square) => new Chess(fen).get(square)?.color === fen.split(" ")[1];

export const expectedMove = ({ quiz, step }) => quiz.line[step * 2] ?? quiz.answer ?? null;
export const isPlayedOut = ({ quiz, step }) => step * 2 + 1 >= quiz.line.length;

export function judgeOnLine({ quiz, step }, { san }) {
  if (san !== quiz.line[step * 2]) return null;
  return { isGood: true, isOnLine: true, chance: quiz.top, reply: quiz.line[step * 2 + 1] ?? null };
}

export function playAnswer(view) {
  const [answer] = replay(view.attempt.move.fen, [view.attempt.reply]);
  return { ...view, step: view.step + 1, fen: answer.fen, answer, picked: null, attempt: null, isShown: false };
}

export async function judge(engine, game, quiz, { san, fen }) {
  if (quiz.isMate) return { isGood: san.endsWith("#"), chance: null, reply: null };
  const top = quiz.top ?? winningChance(await evaluatePosition(engine, game.positions[quiz.ply], NODES.recheck));
  const evaluation = await evaluatePosition(engine, fen, NODES.recheck);
  const chance = 100 - winningChance(evaluation);
  const [replyUci = null] = evaluation.pv;
  return {
    isGood: chance >= top - CLOSE_ENOUGH || chance >= GOOD_ENOUGH,
    chance,
    reply: replyUci && new Chess(fen).move(toMove(replyUci)).san,
    replyUci,
  };
}
