import { Chess } from "chess.js";
import { toUci } from "@insights/board.js";
import { runNetwork } from "./network.js";
import { indexOfMove, toPlanes } from "./planes.js";

export function guessMoves(network, positions) {
  const moves = new Chess(positions.at(-1)).moves({ verbose: true });
  const scores = runNetwork(network, toPlanes(positions));
  const found = moves.map((move) => scores[indexOfMove(move, move.color)]);
  const highest = Math.max(...found);
  const shares = found.map((score) => Math.exp(score - highest));
  const total = shares.reduce((sum, share) => sum + share, 0);
  return moves.map((move, i) => ({ uci: toUci(move), san: move.san, fen: move.after, share: shares[i] / total }));
}
