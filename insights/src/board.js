export const SHORTEST_GAME = 10;
export const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export const opposite = (colour) => (colour === "w" ? "b" : "w");
export const otherSide = (side) => (side === "white" ? "black" : "white");
export const colourToMove = (ply) => (ply % 2 === 0 ? "w" : "b");
export const moveNumber = (ply) => Math.floor(ply / 2) + 1;
export const toMove = (uci) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
export const toUci = ({ from, to, promotion = "" }) => `${from}${to}${promotion}`;
export const notation = (ply, san) => `${moveNumber(ply)}${ply % 2 === 0 ? "." : "…"}${san}`;

export function passTurn(fen) {
  const [pieces, turn, castling, , halfmoves, fullmoves] = fen.split(" ");
  return [pieces, opposite(turn), castling, "-", halfmoves, fullmoves].join(" ");
}

export function materialBalance(fen, colour) {
  let balance = 0;
  for (const letter of fen.split(" ")[0]) {
    const value = PIECE_VALUES[letter.toLowerCase()];
    if (value === undefined) continue;
    balance += (letter === letter.toUpperCase()) === (colour === "w") ? value : -value;
  }
  return balance;
}

export const piecesOf = (chess) => chess.board().flat().filter(Boolean);
