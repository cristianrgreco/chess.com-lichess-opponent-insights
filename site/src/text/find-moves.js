const MOVE =
  /(?<![\p{L}\d-])(?:\d+(?<side>[.…])\u2060?)?(?:(?<castling>O-O(?:-O)?)|[KQRBN]?[a-h]?[1-8]?x?(?<square>[a-h][1-8])(?:=[QRBN])?)[+#]?(?![\p{L}\d-])/gu;

function squareOf({ side, castling, square }) {
  if (!castling) return square;
  return `${castling === "O-O" ? "g" : "c"}${side === "." ? 1 : 8}`;
}

export function findMoves(sentence) {
  const pieces = [];
  let end = 0;
  for (const match of sentence.matchAll(MOVE)) {
    if (match.index > end) pieces.push({ text: sentence.slice(end, match.index), square: null });
    pieces.push({ text: match[0], square: squareOf(match.groups) });
    end = match.index + match[0].length;
  }
  if (end < sentence.length) pieces.push({ text: sentence.slice(end), square: null });
  return pieces;
}
