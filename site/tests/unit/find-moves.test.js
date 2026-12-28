import { findMoves } from "@/text/find-moves.js";

const squaresIn = (sentence) =>
  findMoves(sentence)
    .filter(({ square }) => square)
    .map(({ text, square }) => `${text} ${square}`);

test.each([
  ["9.b4 was their slip. The best answer was 9…\u2060a5.", ["9.b4 b4", "9…\u2060a5 a5"]],
  ["They were already threatening Nxh8, taking your rook.", ["Nxh8 h8"]],
  ["You left your knight on c6, where their bishop could take it.", ["c6 c6"]],
  ["31.exd8=Q+ gets your pawn through to d8.", ["31.exd8=Q+ d8", "d8 d8"]],
  ["Best line: 14.O-O Bxa4 15.R1e2", ["14.O-O g1", "Bxa4 a4", "15.R1e2 e2"]],
  ["12…\u2060O-O-O was the moment to castle.", ["12…\u2060O-O-O c8"]],
  ["12…\u2060O-\u2060O-\u2060O was better than 13.O-\u2060O.", ["12…\u2060O-\u2060O-\u2060O c8", "13.O-\u2060O g1"]],
  ["14.Bxa4 O-O 15.Rf1 O-\u2060O-\u2060O", ["14.Bxa4 a4", "O-O g8", "15.Rf1 f1", "O-\u2060O-\u2060O c8"]],
  ["12.Bxc6 wins a knight. You played O-O.", ["12.Bxc6 c6"]],
  ["Вы уже грозили ходом Фраза Bxa4, забирая ферзя.", ["Bxa4 a4"]],
  ["You went from 92% on move 14 to 4%.", []],
  ["player-a1 and b2b lost to g7x", []],
])("finds the squares in %s", (sentence, expected) => {
  expect(squaresIn(sentence)).toEqual(expected);
  expect(
    findMoves(sentence)
      .map(({ text }) => text)
      .join(""),
  ).toEqual(sentence);
});
