import { Chess } from "chess.js";
import { explainTry } from "@insights/analysis.js";
import { toMove } from "@insights/board.js";
import { isMine } from "@insights/game.js";
import { replay, untilQuiet } from "./lines.js";
import { arrowOf, isFair, missesSomething, toneOfMark } from "./moments.js";
import { markMove, playableMoves } from "./puzzle.js";

const FOLLOWING_MOVES = 4;
const ABOUT_ANOTHER_MOVE = ["better", "shouldCastle", "wrongRecapture", "lostAdvantage", "gainsTime", "betterDefence"];

export const isAboutTheTry = (moment) =>
  !isFair(moment) && !missesSomething(moment) && !ABOUT_ANOTHER_MOVE.includes(moment.reason.kind);

export const canTry = ({ mode, status }) => mode === "game" || (mode === "whatIf" && status !== "checking");

const pathOf = (view) => (view.mode === "whatIf" ? [...view.tried, ...view.following] : []);
const stepOf = (view) => (view.mode === "whatIf" ? view.step : 0);

export const fenShown = (game, view) => pathOf(view)[stepOf(view) - 1]?.fen ?? game.positions[view.position];

export function branchOf(game, { position, tried }) {
  return {
    ...game,
    moves: [
      ...game.moves.slice(0, position),
      ...tried.map((move, i) => ({ ...move, ply: position + i, mine: isMine(game, position + i), spent: null })),
    ],
    positions: [...game.positions.slice(0, position + 1), ...tried.map(({ fen }) => fen)],
  };
}

export const startWhatIf = (view, move) => ({
  mode: "whatIf",
  selected: view.selected,
  position: view.position,
  tried: [...pathOf(view).slice(0, stepOf(view)), move],
  following: [],
  step: stepOf(view) + 1,
  status: "checking",
  moment: null,
  from: view.from ?? { ...view, picked: null },
  picked: null,
  isWalked: true,
});

export const playableAt = (game, view, square) => playableMoves(fenShown(game, view), square);

export async function answerWhatIf(engine, game, { position, tried }) {
  const ply = position + tried.length - 1;
  const fen = tried.at(-2)?.fen ?? game.positions[position];
  const move = tried.at(-1);
  const { line, ...found } = await explainTry(engine, { fen, move, mine: isMine(game, ply) });
  const chess = new Chess(move.fen);
  const sans = line.map((uci) => chess.move(toMove(uci)).san);
  return { moment: { ply, ...found }, following: replay(move.fen, untilQuiet(sans, FOLLOWING_MOVES)) };
}

export function describeWhatIfBoard(game, view) {
  const { tried, following, step, moment, picked } = view;
  const fen = fenShown(game, view);
  const last = [...tried, ...following][step - 1] ?? game.moves[view.position - 1];
  const isAnswered = step === tried.length && moment;
  const arrow = isAnswered && !picked && arrowOf(moment);
  return {
    fen,
    marks: {
      ...(last && markMove(last.uci, isAnswered ? toneOfMark(moment) : "on")),
      ...(picked && { [picked]: "on" }),
    },
    targets: picked ? playableMoves(fen, picked).map(({ to }) => to) : [],
    arrows: arrow ? [arrow] : [],
    momentPly: null,
  };
}
