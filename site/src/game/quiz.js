import { Chess } from "chess.js";
import { materialBalance } from "@insights/board.js";
import { isMine } from "@insights/game.js";
import { pliesToTheEnd, replay } from "./lines.js";
import { compareTrade } from "./material.js";
import { isFair, isFound, isMissedMate, isRepeatedByYourMiss, isSmall, missesSomething, turnOf } from "./moments.js";
import { REASONS } from "./reasons.js";

const STORIES_WITHOUT_A_MOVE = ["outOfTimeAhead", "resignedEven"];
const PLAYABLE_WINS = [3, 5];
const REAL_WIN = 2;
const STAYS_WON = 4;

export function quizOf(game, analysis, moment) {
  const quiz = findQuiz(game, analysis, moment);
  if (!quiz) return null;
  return { ...quiz, last: game.moves[quiz.ply - 1]?.uci ?? null, won: winOf(game, quiz) };
}

function winOf({ side }, { fen, line, wins, isReply = false }) {
  if (!wins) return null;
  const { kind, gain, price, piece, within } = wins;
  const isYours = kind !== "better" && kind.startsWith("misses") !== isReply;
  if (isYours && gain && line.length < within) return { gain, price };
  const won = line.length > 1 ? compareTrade(fen, replay(fen, line).at(-1).fen, side) : null;
  if (won?.gain.length > 0) return won;
  if (isYours && gain) return { gain, price };
  return isYours && piece && REASONS[kind].winsPiece ? { piece } : null;
}

function findQuiz(game, analysis, moment) {
  if (!moment) return wholeGameQuiz(game, analysis);
  if (isMissedMate(moment, analysis)) return moment.mine ? mateQuiz(game, moment.ply) : null;
  if (isFair(moment) || isFound(game, moment)) return null;
  return moment.mine ? moveQuiz(game, moment) : replyQuiz(game, analysis, moment);
}

function wholeGameQuiz(game, { story }) {
  const ply = game.positions.length - 1;
  return STORIES_WITHOUT_A_MOVE.includes(story.kind) && isMine(game, ply)
    ? { ply, fen: game.positions[ply], line: [], isSafeMove: story.kind === "outOfTimeAhead" }
    : null;
}

export const mateQuiz = (game, ply) => ({
  ply,
  fen: game.positions[ply],
  line: [],
  isMate: true,
  played: game.moves[ply].san,
  answer: new Chess(game.positions[ply]).moves().find((san) => san.endsWith("#")),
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
});

function replyQuiz(game, { chances }, moment) {
  const ply = moment.ply + 1;
  const isOver = ply >= chances.length - 1 && new Chess(game.positions[ply]).isGameOver();
  if (missesSomething(moment) || isOver) return null;
  return {
    ply,
    fen: game.positions[ply],
    line: winningLineOf(game, moment),
    answer: moment.reason.reply,
    wins: moment.reason,
    top: moment.after,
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
