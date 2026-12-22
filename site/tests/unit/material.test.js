import { compareMaterial, compareTrade } from "@/game/material.js";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const WHITE_IS_A_KNIGHT_UP = "r1bqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const QUEEN_FOR_ROOK_AND_BISHOP = "rnbqk1n1/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQq - 0 1";
const NOTHING = { pieces: [], points: 0 };

test("shows nobody ahead at the start", () => {
  expect(compareMaterial(START, "white")).toEqual({ yours: NOTHING, theirs: NOTHING });
});

test("says who is ahead, and by what, from the player's side", () => {
  const knight = { pieces: ["n"], points: 3 };

  expect(compareMaterial(WHITE_IS_A_KNIGHT_UP, "white")).toEqual({ yours: knight, theirs: NOTHING });
  expect(compareMaterial(WHITE_IS_A_KNIGHT_UP, "black")).toEqual({ yours: NOTHING, theirs: knight });
});

test("shows what each side has more of, with the points for the one that's ahead", () => {
  expect(compareMaterial(QUEEN_FOR_ROOK_AND_BISHOP, "white")).toEqual({
    yours: { pieces: ["r", "b"], points: 0 },
    theirs: { pieces: ["q"], points: 1 },
  });
});

test("names what a trade won and what it cost, and takes a bishop for a knight as even", () => {
  const bishopForKnight = "r1bqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RN1QKBNR w KQkq - 0 1";

  expect(compareTrade(START, QUEEN_FOR_ROOK_AND_BISHOP, "white")).toEqual({
    gain: [
      { piece: "r", count: 1 },
      { piece: "b", count: 1 },
    ],
    price: [{ piece: "q", count: 1 }],
  });
  expect(compareTrade(START, bishopForKnight, "white")).toEqual({ gain: [], price: [] });
});
