import { Chess } from "chess.js";
import { toMove } from "@insights/board.js";

export function fenOf(position) {
  const [start, moves] = position.split(" moves ");
  const chess = new Chess(start);
  moves?.split(" ").forEach((uci) => chess.move(toMove(uci)));
  return chess.fen();
}
