const KNIGHT_FROM_THE_TOP = [
  "...#....",
  "..####..",
  ".##.###.",
  "########",
  "########",
  "##..####",
  "...#####",
  ".#######",
];

export const KNIGHT_SQUARES = KNIGHT_FROM_THE_TOP.toReversed().flatMap((rank) =>
  Array.from(rank, (square) => square === "#"),
);
