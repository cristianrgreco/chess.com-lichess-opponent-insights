import { Chess } from "chess.js";
import { toUci } from "@insights/board.js";

export async function sayItIsLosing(fen) {
  const [move] = new Chess(fen).moves({ verbose: true });
  return { cp: -1000, mate: null, pv: [toUci(move)] };
}
