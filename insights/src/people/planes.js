const SQUARES = 64;
const PIECES = "pnbrqk";
const HISTORY = 8;
const PLANES_PER_POSITION = 13;
const AFTER_HISTORY = HISTORY * PLANES_PER_POSITION;
const PLANES = 112;
const DIRECTIONS = [
  [0, 1],
  [1, 1],
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, -1],
  [-1, 0],
  [-1, 1],
];
const KNIGHT_MOVES = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
];
const PROMOTION_FILES = [-1, 0, 1];
const PROMOTIONS = "rbq";
const KNIGHT_PLANES = DIRECTIONS.length * 7;
const PROMOTION_PLANES = KNIGHT_PLANES + KNIGHT_MOVES.length;

const sameAs = (fen) => fen.split(" ").slice(0, 4).join(" ");

export function toPlanes(positions) {
  const planes = new Float32Array(PLANES * SQUARES);
  const fill = (plane, value) => planes.fill(value, plane * SQUARES, (plane + 1) * SQUARES);
  const names = positions.map(sameAs);
  const [, turn, castling, , halfmoves] = positions.at(-1).split(" ");
  const isBlack = turn === "b";

  positions.slice(-HISTORY).forEach((fen, i, recent) => {
    const first = (recent.length - 1 - i) * PLANES_PER_POSITION;
    fen
      .split(" ")[0]
      .split("/")
      .forEach((row, fromTop) => {
        const rank = isBlack ? fromTop : 7 - fromTop;
        let file = 0;
        for (const letter of row) {
          if (/\d/.test(letter)) {
            file += Number(letter);
            continue;
          }
          const isTheirs = (letter === letter.toLowerCase()) !== isBlack;
          const plane = first + PIECES.indexOf(letter.toLowerCase()) + (isTheirs ? PIECES.length : 0);
          planes[plane * SQUARES + rank * 8 + file] = 1;
          file++;
        }
      });
    const at = positions.length - recent.length + i;
    if (names.indexOf(names[at]) < at) fill(first + PLANES_PER_POSITION - 1, 1);
  });

  const yours = isBlack ? "qkQK" : "QKqk";
  [...yours].forEach((right, i) => castling.includes(right) && fill(AFTER_HISTORY + i, 1));
  if (isBlack) fill(AFTER_HISTORY + 4, 1);
  fill(AFTER_HISTORY + 5, Number(halfmoves));
  fill(AFTER_HISTORY + 7, 1);
  return planes;
}

function planeOf(files, ranks, promotion) {
  if (promotion && promotion !== "n") {
    return PROMOTION_PLANES + PROMOTION_FILES.indexOf(files) * PROMOTIONS.length + PROMOTIONS.indexOf(promotion);
  }
  const jump = KNIGHT_MOVES.findIndex(([x, y]) => x === files && y === ranks);
  if (jump >= 0) return KNIGHT_PLANES + jump;
  const steps = Math.max(Math.abs(files), Math.abs(ranks));
  const direction = DIRECTIONS.findIndex(([x, y]) => x * steps === files && y * steps === ranks);
  return direction * 7 + steps - 1;
}

const rookOf = { g: "h", c: "a" };
const targetOf = ({ san, to }) => (san.startsWith("O-O") ? rookOf[to[0]] + to[1] : to);

export function indexOfMove({ from, promotion, ...move }, colour) {
  const readSquare = (square) => [
    square.charCodeAt(0) - 97,
    colour === "b" ? 8 - Number(square[1]) : Number(square[1]) - 1,
  ];
  const [[file, rank], [toFile, toRank]] = [from, targetOf(move)].map(readSquare);
  return planeOf(toFile - file, toRank - rank, promotion) * SQUARES + rank * 8 + file;
}
