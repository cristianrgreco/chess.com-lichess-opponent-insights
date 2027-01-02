import { Chess } from "chess.js";
import { materialBalance } from "@insights/board.js";
import { isMine } from "@insights/game.js";
import { pliesToTheEnd, replay, untilQuiet } from "./lines.js";
import { compareTrade } from "./material.js";
import {
  answerOf,
  isFair,
  isFound,
  isMissedMate,
  isRepeatedByYourMiss,
  isSmall,
  missesSomething,
  turnOf,
} from "./moments.js";
import { playedAt, verdictOf } from "./played-move.js";
import { CLOSE_ENOUGH, givesMate, playableMoves } from "./puzzle.js";
import { REASONS } from "./reasons.js";

const OUT_OF_TIME = ["outOfTimeAhead", "resignedNoTime"];
const STORIES_WITHOUT_A_MOVE = [...OUT_OF_TIME, "resignedEven"];
const PLAYABLE_WINS = [3, 5];
const REAL_WIN = 2;
const STAYS_WON = 4;

export function quizOf(game, analysis, moment) {
  const quiz = makeQuiz(game, analysis, moment);
  const own = quiz?.isReply && analysis.moments.find(({ ply, mine }) => mine && ply === quiz.ply);
  return (own && makeQuiz(game, analysis, own)) || quiz;
}

function makeQuiz(game, analysis, moment) {
  const quiz = findQuiz(game, analysis, moment);
  if (!quiz || needsAnotherPiece(quiz)) return null;
  return { ...quiz, last: game.moves[quiz.ply - 1]?.uci ?? null, won: winOf(game, quiz, moment) };
}

export function questionAt(game, analysis, explained, fen) {
  const position = game.positions.indexOf(fen);
  const plies = [position, position - 1].filter((ply) => game.moves[ply]);
  const findFirst = (moments) =>
    moments.map((moment) => ({ moment, quiz: quizOf(game, analysis, moment) })).find(({ quiz }) => quiz?.fen === fen) ??
    null;
  const keyMoves = plies.map((ply) => analysis.moments.find((moment) => moment.ply === ply) ?? null);
  const known = findFirst([...(turnOf(analysis) ? [] : [null]), ...keyMoves.filter(Boolean)]);
  if (known) return known;
  const slips = plies
    .filter((_, i) => !keyMoves[i])
    .map((ply) => playedAt(game, analysis, ply, explained.get(ply)))
    .filter((played) => verdictOf(played) === "slip");
  const unexplained = slips.filter(({ reason }) => !reason).map(({ ply }) => ply);
  return unexplained.length > 0 ? { unexplained } : findFirst(slips);
}

const promotesToAnother = (san) => /=[RBN]/.test(san);
const needsAnotherPiece = ({ line, answer, isMate }) =>
  !isMate && [answer, ...line.filter((_, i) => i % 2 === 0)].some(promotesToAnother);

function winOf({ side, positions }, { fen, line, wins, isReply = false }, moment) {
  if (!wins) return null;
  const { kind, within } = wins;
  const isYours = kind !== "better" && kind.startsWith("misses") !== isReply;
  if (!isYours && line.length < 2) return null;
  const played = untilQuiet(answerOf(moment), Math.max(line.length, 1, (isYours && within) || 0));
  const won = compareTrade(positions[moment.ply], replay(fen, played).at(-1).fen, side);
  return won.gain.length > 0 ? won : null;
}

function findQuiz(game, analysis, moment) {
  if (!moment) return wholeGameQuiz(game, analysis);
  if (isMissedMate(moment, analysis)) return moment.mine ? mateQuiz(game, moment.ply) : null;
  if (isFair(moment) || isFound(game, moment)) return null;
  return moment.mine ? moveQuiz(game, moment) : replyQuiz(game, analysis, moment);
}

function wholeGameQuiz(game, { story }) {
  const ply = game.positions.length - 1;
  const isOpen = isMine(game, ply) && !new Chess(game.positions[ply]).isGameOver();
  return STORIES_WITHOUT_A_MOVE.includes(story.kind) && isOpen
    ? { ply, fen: game.positions[ply], line: [], isSafeMove: OUT_OF_TIME.includes(story.kind) }
    : null;
}

export const mateQuiz = (game, ply) => ({
  ply,
  fen: game.positions[ply],
  line: [],
  isMate: true,
  played: game.moves[ply].san,
  answer: playableMoves(game.positions[ply]).find(({ san }) => givesMate(san)).san,
});

const moveQuiz = (game, moment) => ({
  ply: moment.ply,
  fen: game.positions[moment.ply],
  line: winningLineOf(game, moment),
  answer: moment.reason.best,
  wins: moment.reason,
  top: moment.before,
  after: moment.after,
  played: game.moves[moment.ply].san,
  inTheGame: { san: game.moves[moment.ply].san, chance: moment.after },
});

function replyQuiz(game, { chances }, moment) {
  const ply = moment.ply + 1;
  const isOver = ply >= chances.length - 1 && new Chess(game.positions[ply]).isGameOver();
  if (missesSomething(moment) || isOver) return null;
  const after = chances[ply + 1];
  const isSlip = moment.after - after > CLOSE_ENOUGH;
  return {
    ply,
    fen: game.positions[ply],
    line: winningLineOf(game, moment),
    answer: moment.reason.reply,
    wins: moment.reason,
    top: moment.after,
    ...(isSlip && { played: game.moves[ply].san, after }),
    ...(game.moves[ply] && { inTheGame: { san: game.moves[ply].san, chance: after } }),
    isReply: true,
  };
}

function winningLineOf(game, moment) {
  const { ply, mine, reason } = moment;
  const told = storyLineOf(moment);
  if (told.length > 1) return told;
  const line = mine ? reason.bestMoves : reason.replyMoves;
  const later = line.slice(0, pliesToAWin(game.positions[mine ? ply : ply + 1], line));
  return later.length > 0 ? later : told;
}

const lastOfYours = (plies) => Math.ceil(plies / 2) * 2 - 1;

function storyLineOf(moment) {
  const { mine, reason } = moment;
  if (mine !== missesSomething(moment)) return [];
  const line = mine ? reason.bestMoves : reason.replyMoves;
  const isWonNextMove = REASONS[reason.kind].winsNextMove && line[2]?.includes("x");
  const plies = isWonNextMove ? 3 : pliesToTheEnd(reason);
  return line.slice(0, lastOfYours(Math.min(plies, line.length)));
}

function pliesToAWin(fen, moves) {
  const chess = new Chess(fen);
  const you = chess.turn();
  const before = materialBalance(fen, you);
  const gains = moves.map((san) => materialBalance(chess.move(san).after, you) - before);
  const isWon = (plies) =>
    gains.length > plies + 1 && Math.min(...gains.slice(plies - 1, plies - 1 + STAYS_WON)) >= REAL_WIN;
  return isWon(1) ? 0 : (PLAYABLE_WINS.find(isWon) ?? 0);
}

const WHOLE_GAME = "game";
export const insightKeyOf = (moment) => moment?.ply ?? WHOLE_GAME;

const swingOf = ({ before, after }) => Math.abs(after - before);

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
