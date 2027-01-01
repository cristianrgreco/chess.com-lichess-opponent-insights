import { Chess } from "chess.js";
import { isMine } from "@insights/game.js";
import { findObjection } from "./lines.js";
import { arrowOf, missesSomething, openingMoment, toneOfMark } from "./moments.js";
import { describeLineBoard, describePuzzleBoard, markMove, placeOf, showQuiz } from "./puzzle.js";
import { mateQuiz } from "./quiz.js";
import { chanceOfTry, describePicked, describeWhatIfBoard, judgedTry } from "./what-if.js";

const mainPosition = (game, { story }) => (story.turn === null ? game.positions.length - 1 : story.turn + 1);

export const showMain = (game, analysis) => ({
  mode: "game",
  selected: null,
  position: mainPosition(game, analysis),
});
export const showMoment = ({ ply, isTurn, avoiding = null }) => ({
  mode: "game",
  selected: isTurn ? null : ply,
  position: ply + 1,
  avoiding,
});
export function showLine(view, { line, step, isWalked = false }) {
  const judged = judgedTry(view);
  const yours = judged ? { ...judged, view } : (view.yours ?? null);
  return { mode: "line", ...placeOf(view), line, step, isWalked, yours };
}

export const isSameView = (one, other) => one === other || Boolean(one?.line && one.line === other?.line);

export function openingView(game, analysis, { isFromCard, focus }) {
  const focused = focus === null ? null : analysis.moments.find(({ ply }) => ply === focus);
  const moment = focused ?? (isFromCard ? openingMoment(analysis) : null);
  if (!moment) return showMain(game, analysis);
  const view = showMoment(moment);
  return analysis.hook?.kind === "missedMate" && analysis.hook.ply === moment.ply
    ? showQuiz(view, mateQuiz(game, moment.ply))
    : view;
}

export const keepSentence = (view, openedOn) => ({
  ...view,
  avoiding: view.selected === openedOn.selected ? openedOn.avoiding : null,
});

export function positionShown({ mode, position, line, quiz, base }) {
  if (mode === "whatIf") return base.ply;
  if (mode === "line") return line.start;
  return mode === "try" ? quiz.ply : position;
}

export function chanceShown(view, chances) {
  const { mode, position, line, quiz } = view;
  if (mode === "whatIf") return chanceOfTry(view) ?? chanceShown(view.from, chances);
  if (mode === "line") return line.chance;
  return chances[mode === "try" ? quiz.ply : position];
}

export function describeBoard(game, view, moment, isRevealed) {
  if (view.mode === "line") return { ...describeLineBoard(view), ...describePicked(game, view) };
  if (view.mode === "try") return describePuzzleBoard(view);
  if (view.mode === "whatIf") return describeWhatIfBoard(game, view);
  const { position } = view;
  const last = game.moves[position - 1];
  const isMoment = moment?.ply === position - 1;
  const tone = isMoment ? toneOfMark(moment) : "on";
  const isAnswer = moment && !moment.mine !== missesSomething(moment);
  const arrow = isMoment && (isRevealed || !isAnswer) && arrowOf(moment);
  return {
    fen: game.positions[position],
    marks: last ? markMove(last.uci, tone) : {},
    arrows: arrow && !view.picked ? [arrow] : [],
    ...describePicked(game, view),
    momentPly: isMoment ? moment.ply : null,
  };
}

export function clocksAt(game, position) {
  const clockOf = (mine) => {
    const last = game.moves.findLast((move) => move.ply < position && move.mine === mine);
    return last ? last.clock : (game.timeControl?.initial ?? null);
  };
  return { yours: clockOf(true), theirs: clockOf(false) };
}

export function objectionTo(game, view) {
  if (view.mode === "line") {
    const { kind, start, fen, moves } = view.line;
    return kind === "best" && isMine(game, start) ? findObjection(start, fen, moves[0], moves[1]?.san) : null;
  }
  const { quiz, step, fen, attempt } = judgedTry(view) ?? {};
  const isDiscussed = attempt?.isGood && attempt.reply && !quiz.isMate && !view.isPlayed;
  if (!isDiscussed || (attempt.isOnLine && quiz.line.length > 1)) return null;
  return new Chess(attempt.move.fen).isGameOver()
    ? null
    : findObjection(quiz.ply + step * 2, fen, attempt.move, attempt.reply);
}
