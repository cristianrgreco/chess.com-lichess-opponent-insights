import { PIECE_VALUES } from "@insights/board.js";
import { readPieces } from "../components/pieces.js";

const SHOWN = ["q", "r", "b", "n", "p"];

export function compareMaterial(fen, side) {
  const counts = Object.fromEntries(SHOWN.map((piece) => [piece, 0]));
  for (const { code } of readPieces(fen)) {
    const piece = code.toLowerCase();
    const isYours = (code !== piece) === (side === "white");
    if (piece in counts) counts[piece] += isYours ? 1 : -1;
  }
  const points = SHOWN.reduce((total, piece) => total + counts[piece] * PIECE_VALUES[piece], 0);
  const extra = (sign) => ({
    pieces: SHOWN.flatMap((piece) => Array(Math.max(0, counts[piece] * sign)).fill(piece)),
    points: Math.max(0, points * sign),
  });
  return { yours: extra(1), theirs: extra(-1) };
}

export function compareTrade(before, after, side) {
  const [had, has] = [before, after].map((fen) => compareMaterial(fen, side));
  const count = ({ pieces }, piece) => pieces.filter((other) => other === piece).length;
  const change = Object.fromEntries(
    SHOWN.map((piece) => {
      const balance = (material) => count(material.yours, piece) - count(material.theirs, piece);
      return [piece, balance(has) - balance(had)];
    }),
  );
  for (const [minor, other] of [
    ["b", "n"],
    ["n", "b"],
  ]) {
    const swapped = Math.max(0, Math.min(change[minor], -change[other]));
    change[minor] -= swapped;
    change[other] += swapped;
  }
  const list = (sign) =>
    SHOWN.filter((piece) => change[piece] * sign > 0).map((piece) => ({ piece, count: Math.abs(change[piece]) }));
  return { gain: list(1), price: list(-1) };
}
