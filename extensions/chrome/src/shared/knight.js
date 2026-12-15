const KNIGHT = ["...#....", "..####..", ".##.###.", "########", "########", "##..####", "...#####", ".#######"];

export const KNIGHT_SQUARES = KNIGHT.flatMap((rank) => Array.from(rank, (square) => square === "#"));
