const FILES = "abcdefgh";

export const squareName = (column, row) => `${FILES[column]}${8 - row}`;
export const columnOf = (square) => FILES.indexOf(square[0]);
export const rowOf = (square) => 8 - Number(square[1]);

export function readPieces(fen) {
  return fen
    .split(" ")[0]
    .split("/")
    .flatMap((rank, row) =>
      Array.from(
        rank.replace(/\d/g, (count) => " ".repeat(count)),
        (letter, column) => (letter === " " ? null : { square: squareName(column, row), code: letter }),
      ),
    )
    .filter(Boolean);
}

const distance = (a, b) => Math.hypot(columnOf(a) - columnOf(b), rowOf(a) - rowOf(b));

export function followPieces(before, after) {
  const unused = new Set(before);
  const stayed = after.map((piece) => {
    const same = before.find((old) => unused.has(old) && old.square === piece.square && old.code === piece.code);
    if (same) unused.delete(same);
    return same ? { ...piece, id: same.id } : piece;
  });
  let nextId = Math.max(0, ...before.map(({ id }) => id)) + 1;
  return stayed.map((piece) => {
    if (piece.id !== undefined) return piece;
    const [nearest] = [...unused]
      .filter((old) => old.code === piece.code)
      .toSorted((a, b) => distance(a.square, piece.square) - distance(b.square, piece.square));
    if (nearest) unused.delete(nearest);
    return { ...piece, id: nearest ? nearest.id : nextId++ };
  });
}
