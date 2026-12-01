import { parseClocksFromPgn, parseIncrement, parseMoveTimes } from "@/core/chesscom/parse-move-times.js";
import { createGame } from "../../../support/chesscom.js";
import { chesscomSampleGames } from "../../../support/fixtures.js";

const { pgn } = createGame();

test("should parse clock times in seconds from a PGN", () => {
  const clocks = parseClocksFromPgn(pgn);

  expect(clocks.slice(0, 4)).toEqual([300, 296.4, 299, 294.3]);
  expect(clocks).toHaveLength(48);
});

test("should parse clock times over an hour", () => {
  expect(parseClocksFromPgn("1. e4 {[%clk 1:30:00]} 1... e5 {[%clk 1:29:58.5]}")).toEqual([5400, 5398.5]);
});

test("should parse the increment from the time control", () => {
  expect(parseIncrement({ time_control: "180+2", pgn })).toEqual(2);
  expect(parseIncrement({ time_control: "300", pgn })).toEqual(0);
  expect(parseIncrement({ time_control: "1/259200", pgn })).toEqual(0);
});

test("should parse the increment from the PGN when there is no time control", () => {
  expect(parseIncrement({ pgn: '[TimeControl "600+5"]\n\n1. e4' })).toEqual(5);
});

test("should return the time remaining and time taken for each of white's moves", () => {
  const [moveTimes] = parseMoveTimes([createGame()], "white");

  expect(moveTimes.slice(0, 3)).toEqual([
    [300, 1],
    [299, 0.6],
    [298.4, 0.1],
  ]);
  expect(moveTimes).toHaveLength(23);
});

test("should return the time remaining and time taken for each of black's moves", () => {
  const [moveTimes] = parseMoveTimes([createGame({ colour: "black" })], "black");

  expect(moveTimes.slice(0, 3)).toEqual([
    [296.4, 2.1],
    [294.3, 1.6],
    [292.7, 0.3],
  ]);
});

test("should add the increment back to the time taken", () => {
  // Hikaru (white) in a 5+1 game: clocks after his moves are 300.6, 300.5, 300.9, 301.5, 301
  const game = chesscomSampleGames()[26];
  expect(game.time_control).toEqual("300+1");

  const [whiteMoveTimes] = parseMoveTimes([game], "white");
  const [blackMoveTimes] = parseMoveTimes([game], "black");

  expect(whiteMoveTimes.slice(0, 4)).toEqual([
    [300.6, 1.1],
    [300.5, 0.6],
    [300.9, 0.4],
    [301.5, 1.5],
  ]);
  expect(blackMoveTimes.slice(0, 4)).toEqual([
    [299.8, 1.4],
    [299.4, 0.7],
    [299.7, 4.3],
    [296.4, 1.3],
  ]);
});

test("should never return negative times", () => {
  for (const colour of ["white", "black"]) {
    for (const moveTimes of parseMoveTimes(chesscomSampleGames(), colour)) {
      for (const [timeRemaining, timeTaken] of moveTimes) {
        expect(timeRemaining).toBeGreaterThanOrEqual(0);
        expect(timeTaken).toBeGreaterThanOrEqual(0);
      }
    }
  }
});

test("should return move times per game", () => {
  const moveTimes = parseMoveTimes([createGame(), createGame()], "white");

  expect(moveTimes).toHaveLength(2);
  expect(moveTimes[1][0]).toEqual([300, 1]);
});

test("should return no move times for a game without clocks", () => {
  const game = { ...createGame(), pgn: '[Event "Live Chess"]\n\n1. e4 e5 1-0\n' };

  expect(parseMoveTimes([game], "white")).toEqual([[]]);
});
