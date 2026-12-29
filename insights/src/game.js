import { Chess } from "chess.js";
import { colourToMove, materialBalance, toMove, toUci } from "./board.js";
import { timeSpent } from "./clocks.js";

export { SHORTEST_GAME } from "./board.js";

const UCI = /^[a-h][1-8][a-h][1-8][nbrq]?$/;
const SETTLING_PLIES = 4;

export function createGame({
  moves,
  clocks = [],
  finalClock = null,
  timeControl = null,
  side,
  site,
  mayBerserk = site === "lichess",
  ending,
  result,
  ...details
}) {
  const replayed = replay(moves);
  if (!replayed) return null;

  const colour = side === "white" ? "w" : "b";
  const hasClocks = timeControl !== null && clocks.length === moves.length && moves.length > 0;
  const { initial = null, spent = [] } = hasClocks
    ? timeSpent(clocks, timeControl, { side, site, mayBerserk, endsOnTheBoard: replayed.endsOnTheBoard })
    : {};

  return {
    ...details,
    result,
    ending: (result === "drew" && replayed.drawnBy) || ending,
    site,
    side,
    colour,
    timeControl,
    mayBerserk,
    initial,
    finalClock: hasClocks ? finalClock : null,
    positions: replayed.positions,
    moves: replayed.moves.map((move, ply) => ({
      ...move,
      ply,
      mine: move.colour === colour,
      clock: hasClocks ? clocks[ply] : null,
      spent: hasClocks ? spent[ply] : null,
    })),
  };
}

function replay(notations) {
  const chess = new Chess();
  const positions = [chess.fen()];
  const moves = [];
  for (const text of notations) {
    try {
      const {
        san,
        color: colour,
        piece,
        captured,
        from,
        to,
        promotion,
      } = chess.move(UCI.test(text) ? toMove(text) : text);
      moves.push({ san, uci: toUci({ from, to, promotion }), colour, piece, captured });
    } catch {
      return null;
    }
    positions.push(chess.fen());
  }
  return { positions, moves, drawnBy: drawnBy(chess), endsOnTheBoard: isSettled(chess) };
}

const isSettled = (chess) => chess.isCheckmate() || chess.isStalemate() || chess.isInsufficientMaterial();

function drawnBy(chess) {
  if (chess.isStalemate()) return "stalemate";
  if (chess.isInsufficientMaterial()) return "insufficient";
  if (chess.isThreefoldRepetition()) return "repetition";
  return chess.isDrawByFiftyMoves() ? "fiftyMoves" : null;
}

export const isMine = (game, ply) => colourToMove(ply) === game.colour;
export const hasClocks = (game) => game.initial !== null;

export function lastClock(game, mine) {
  const ranAtTheEnd = isMine(game, game.moves.length) === mine;
  if (ranAtTheEnd && game.finalClock !== null) return game.finalClock;
  return game.moves.findLast((move) => move.mine === mine)?.clock ?? null;
}

export function settledMaterial({ positions, colour }) {
  const balances = positions.map((fen) => materialBalance(fen, colour));
  return balances.map((_, i) => {
    const next = balances.slice(i, i + SETTLING_PLIES).toSorted((a, b) => a - b);
    return next[Math.floor(next.length / 2)];
  });
}
