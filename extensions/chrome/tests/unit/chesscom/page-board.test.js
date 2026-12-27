import "@/chesscom/page-board.iife.js";
import { setBoard } from "../page-fixtures.js";

const { dataset } = document.documentElement;

function readBoard() {
  document.dispatchEvent(new Event("ca-read-board"));
  return { ...dataset };
}

afterEach(() => {
  delete dataset.caGameType;
  document.body.replaceChildren();
});

test("passes on the speed of the game on the board, and nothing else about it", () => {
  setBoard(document, { gameType: "rapid" });

  expect(readBoard()).toEqual({ caGameType: "rapid" });
});

test.each([
  ["has no time control, which Chess.com calls blitz", {}],
  ["has a variant on it", { gameType: "blitz", variant: "chess960" }],
])("passes on nothing when the board %s", (_, game) => {
  setBoard(document, game);

  expect(readBoard()).toEqual({});
});

test("passes on nothing before the board is there", () => {
  expect(readBoard()).toEqual({});

  document.body.append(document.createElement("wc-chess-board"));

  expect(readBoard()).toEqual({});
});
