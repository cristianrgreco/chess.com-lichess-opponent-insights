import { Chess } from "chess.js";
import { opposite, toMove, toUci } from "@insights/board.js";
import { winningChance } from "@insights/chances.js";
import { evaluatePosition, NODES } from "@insights/analysis.js";
import { isMine } from "@insights/game.js";
import { LEVELS } from "@insights/story.js";

const GOOD_ENOUGH = 75;
const CLOSE_ENOUGH = 10;
const BEST_MOVES = { plain: 3, middle: 3, strong: 7 };
const REPLIES = { plain: 3, middle: 3, strong: 5 };
const STORIES_WITHOUT_A_MOVE = ["outOfTimeAhead", "resignedEven"];
const ABOUT_MATERIAL = ["lostQueen", "heldUntil", "aheadUntil", "aheadForGood"];
const NEARBY_PLIES = 3;

export const isPlain = ({ level }) => level === LEVELS.plain;
export const turnOf = ({ moments }) => moments.find(({ isTurn }) => isTurn) ?? null;
export const isFair = ({ reason }) => reason.kind === "notAMistake";
export const toneOf = ({ before, after }) => (after >= before ? "good" : "bad");
const missesSomething = ({ kind }) => kind.startsWith("misses");

export function isMissedMate({ ply, reason }, { hook }) {
  const isHook = ["missedMate", "theyMissedMate"].includes(hook?.kind) && hook.ply === ply;
  return isHook || (reason.kind === "missesMate" && reason.moves === 1);
}

export const isSmall = ({ isTurn, isOnCard, reason }) => !isTurn && !isOnCard && reason.kind === "better";

export function openingMoment({ hook, moments }) {
  if (!hook) return null;
  const onCard = moments.find(({ isOnCard }) => isOnCard) ?? null;
  if (!ABOUT_MATERIAL.includes(hook.kind) || (onCard && !isFair(onCard))) return onCard;
  return moments.findLast(({ ply }) => ply < hook.ply && hook.ply - ply <= NEARBY_PLIES) ?? onCard;
}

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

export function quizOf(game, analysis, moment) {
  const { story, chances } = analysis;
  if (!moment) {
    const ply = game.positions.length - 1;
    return STORIES_WITHOUT_A_MOVE.includes(story.kind) && isMine(game, ply)
      ? { ply, isSafeMove: story.kind === "outOfTimeAhead" }
      : null;
  }
  if (isMissedMate(moment, analysis)) return moment.mine ? mateQuiz(game, moment.ply) : null;
  if (isFair(moment)) return null;
  if (moment.mine) return { ply: moment.ply, top: moment.before, played: game.moves[moment.ply].san };
  const isOver = moment.ply + 1 >= chances.length - 1 && new Chess(game.positions[moment.ply + 1]).isGameOver();
  return missesSomething(moment.reason) || isOver ? null : { ply: moment.ply + 1, top: moment.after, isReply: true };
}

export const mateQuiz = (game, ply) => ({
  ply,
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
  const moves = (isYours ? reason.bestMoves : reason.replyMoves).slice(0, BEST_MOVES[level]);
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
    moves: replay(game.positions[start], reason.replyMoves.slice(0, REPLIES[level])),
    chance: after,
    tone: "bad",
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
