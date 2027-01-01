import { toUci } from "../src/board.js";
import { guessMoves } from "../src/people/guess-moves.js";
import { networkFor } from "../scripts/people.js";
import { Chess } from "chess.js";

const LEVEL = 1500;

function positionsOf(moves) {
  const chess = new Chess();
  return [chess.fen(), ...moves.map((move) => (chess.move(move), chess.fen()))];
}

const guess = (moves, level = LEVEL) =>
  guessMoves(networkFor(level), positionsOf(moves)).toSorted((a, b) => b.share - a.share);
const shareOf = (guesses, san) => guesses.find((move) => move.san === san).share;

test("gives every legal move a share, and nothing else", () => {
  const moves = ["e4", "e5", "Nf3", "Nc6", "Bc4"];
  const guesses = guess(moves);

  expect(guesses.map(({ uci }) => uci).toSorted()).toEqual(
    new Chess(positionsOf(moves).at(-1)).moves({ verbose: true }).map(toUci).toSorted(),
  );
  expect(guesses.reduce((sum, { share }) => sum + share, 0)).toBeCloseTo(1);
});

test.each([
  ["the usual first move", [], "e4"],
  ["a recapture", ["e4", "d5", "exd5"], "Qxd5"],
  [
    "castling, which the network writes as the king taking its rook",
    ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "d3", "Nf6"],
    "O-O",
  ],
  [
    "a queen, when a pawn promotes",
    [
      "a4",
      "b5",
      "axb5",
      "a6",
      "bxa6",
      "Bb7",
      "axb7",
      "h6",
      "bxa8=Q",
      "h5",
      "h4",
      "c5",
      "b4",
      "cxb4",
      "c3",
      "bxc3",
      "d4",
      "c2",
      "e3",
    ],
    "cxb1=Q",
  ],
])("expects %s", (_, moves, expected) => {
  const [first, second, third] = guess(moves);

  expect([first, second, third].map(({ san }) => san)).toContain(expected);
});

test("knows that stronger players fall for the scholar's mate less often", () => {
  const moves = ["e4", "e5", "Bc4", "Nc6", "Qh5"];
  const blunder = (level) => shareOf(guess(moves, level), "Nf6");

  expect(blunder(1900)).toBeLessThan(blunder(1100) / 2);
});
