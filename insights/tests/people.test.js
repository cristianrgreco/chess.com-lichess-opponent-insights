import { readFileSync } from "node:fs";
import { likeliest } from "../src/at-your-level.js";
import { toUci } from "../src/board.js";
import { guessMoves } from "../src/people/guess-moves.js";
import { askPeople, networkFor } from "../scripts/people.js";
import { PEOPLES_GUESSES } from "./support/games.js";
import { packGuesses } from "./support/recorded-engine.js";
import { recordedGame } from "./support/recorded-analysis.js";
import { Chess } from "chess.js";

const LEVEL = 1500;
const EVERY = 8;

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

test("still guesses what was recorded", async () => {
  const guessed = Object.entries(JSON.parse(readFileSync(PEOPLES_GUESSES, "utf8")));
  const some = guessed.filter(([, positions], i) => i % EVERY === 0 && Object.keys(positions).length > 0);

  for (const [id, positions] of some) {
    const game = recordedGame(id);
    const [ply, recorded] = Object.entries(positions).at(-1);
    const guesses = await askPeople(game)(game.positions.slice(0, Number(ply) + 1));
    expect(packGuesses(likeliest(guesses)), id).toBe(recorded);
  }
  expect(some.length).toBeGreaterThan(4);
});
