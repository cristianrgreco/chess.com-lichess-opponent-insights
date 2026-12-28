const MOVE =
  /(?<![\p{L}\d-])(?:\d+(?<side>[.…])\u2060?)?(?:(?<castling>O-\u2060?O(?<long>-\u2060?O)?)|[KQRBN]?[a-h]?[1-8]?x?(?<square>[a-h][1-8])(?:=[QRBN])?)[+#]?(?![\p{L}\d-])/gu;

const ENDS_WITH_WHITES_MOVE = /\d\.\S+ $/;

function rankOfCastling(side, before) {
  if (side) return side === "." ? 1 : 8;
  return ENDS_WITH_WHITES_MOVE.test(before) ? 8 : null;
}

function squareOf({ side, castling, long, square }, before) {
  if (!castling) return square;
  const rank = rankOfCastling(side, before);
  return rank && `${long ? "c" : "g"}${rank}`;
}

export function findMoves(sentence) {
  const pieces = [];
  let end = 0;
  for (const match of sentence.matchAll(MOVE)) {
    if (match.index > end) pieces.push({ text: sentence.slice(end, match.index), square: null });
    pieces.push({ text: match[0], square: squareOf(match.groups, sentence.slice(0, match.index)) });
    end = match.index + match[0].length;
  }
  if (end < sentence.length) pieces.push({ text: sentence.slice(end), square: null });
  return pieces;
}
