import "@/chesscom/page-board.iife.js";
import { readBoardGameType, readFinishedBoard } from "@/chesscom/board.js";
import { setBoard } from "../page-fixtures.js";

const LINE = [
  { san: "e4", time: 1799, fen: "after e4" },
  { san: "e5", time: 1750, fen: "after e5" },
  { san: "Nf3", time: 1700, fen: "after Nf3" },
];
const THREE_MINUTES = { baseTime: 180_000, increment: 0 };

afterEach(() => document.body.replaceChildren());

test("reads the speed, and leaves nothing on the page", () => {
  setBoard(document, { gameType: "rapid" });

  expect(readBoardGameType(document)).toEqual("rapid");
  expect({ ...document.documentElement.dataset }).toEqual({});
});

test.each([
  ["has no time control, which Chess.com calls blitz", {}],
  ["has a variant on it", { gameType: "blitz", variant: "chess960" }],
])("gives no speed when the board %s", (_, game) => {
  setBoard(document, game);

  expect(readBoardGameType(document)).toBeNull();
});

test("gives nothing before the board is ready", () => {
  expect([readBoardGameType(document), readFinishedBoard(document)]).toEqual([null, null]);

  document.body.append(document.createElement("wc-chess-board"));

  expect([readBoardGameType(document), readFinishedBoard(document)]).toEqual([null, null]);
});

test.each(["*", undefined, "?"])("never reads the moves of a game without a result (%s)", (result) => {
  const game = setBoard(document, { gameType: "blitz", line: LINE });
  game.getResult = () => result;

  expect([readBoardGameType(document), readFinishedBoard(document)]).toEqual(["blitz", null]);
  expect(game.getLine).not.toHaveBeenCalled();
});

test("reads a finished game", () => {
  setBoard(document, { result: "1-0", timeControl: THREE_MINUTES, line: LINE });

  expect(readFinishedBoard(document)).toEqual({
    result: "1-0",
    moves: ["e4", "e5", "Nf3"],
    spent: [0.1, 5, 9.9],
    lastClocks: [170, 175],
  });
});

test("counts the increment, and at least a tenth of a second for each move, as Chess.com does", () => {
  const line = [1820, 1810, 1840, 1829, undefined].map((time) => ({ san: "e4", time }));
  setBoard(document, { result: "1/2-1/2", timeControl: { baseTime: 180_000, increment: 2000 }, line });

  expect(readFinishedBoard(document).spent).toEqual([0.1, 1, 0.1, 0.1, 0.1]);
});

test("reads a finished game that had no clock", () => {
  setBoard(document, { result: "0-1", line: [{ san: "e4" }] });

  expect(readFinishedBoard(document)).toMatchObject({ moves: ["e4"], spent: [] });
});
