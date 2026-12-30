import { Chess } from "chess.js";
import { toMove } from "@insights/board.js";
import { winningChance } from "@insights/chances.js";
import { chanceWhenOver, countDecided, endOf, isGoodEnd, positionWithPath } from "@/library/play-out.js";

const CHECK_NODES = 50_000;
const LONGEST = 50;

export const checkKeyOf = ({ key, goal }) => `${key}/${goal.name}/${goal.chance}`;

const weigh = (state, chance) => ({ ...state, chance, ...(state.moves > 0 && countDecided(state, chance)) });

function playMove(state, uci, isYours) {
  const chess = new Chess(state.fen);
  chess.move(toMove(uci));
  return {
    ...state,
    path: [...state.path, { fen: state.fen, uci }],
    fen: chess.fen(),
    ply: state.ply + 1,
    moves: state.moves + (isYours ? 1 : 0),
  };
}

export async function isReachable({ game, ply, goal }, engine) {
  let state = { fen: game.positions[ply], path: [], ply, moves: 0, chance: null, wonFor: 0, lostFor: 0 };
  while (state.moves <= LONGEST) {
    const isYours = (state.ply - ply) % 2 === 0;
    const isOver = chanceWhenOver(new Chess(state.fen), state.path) !== null;
    const evaluation = isOver ? null : await engine.evaluate(positionWithPath(state), CHECK_NODES);
    if (isYours && evaluation) state = weigh(state, winningChance(evaluation));
    const end = endOf(state, game.side, goal);
    if (end) return isGoodEnd(end);
    state = playMove(state, evaluation.pv[0], isYours);
  }
  return false;
}
