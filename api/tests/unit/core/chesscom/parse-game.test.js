import { parseAccuracy, parseGame } from "@/core/chesscom/parse-game.js";
import { createGame } from "../../../support/chesscom.js";
import { chesscomSampleGames } from "../../../support/fixtures.js";

test.each([
  ["win", "checkmated", { result: "win", ending: "checkmated" }],
  ["win", "timeout", { result: "win", ending: "timeout" }],
  ["win", "abandoned", { result: "win", ending: "abandoned" }],
  ["checkmated", "win", { result: "lose", ending: "checkmated" }],
  ["resigned", "win", { result: "lose", ending: "resigned" }],
  ["abandoned", "win", { result: "lose", ending: "abandoned" }],
  ["stalemate", "stalemate", { result: "draw", ending: "stalemate" }],
  ["timevsinsufficient", "timevsinsufficient", { result: "draw", ending: "timevsinsufficient" }],
])("should parse a player's %s against %s", (result, rivalResult, expected) => {
  for (const colour of ["white", "black"]) {
    expect(parseGame(createGame({ result, rivalResult, colour }), colour)).toMatchObject(expected);
  }
});

test("should read the player's own accuracy, if the game was reviewed", () => {
  const game = createGame({ accuracies: { white: 81.3, black: 74.6 } });

  expect(parseAccuracy(game, "white")).toEqual(81.3);
  expect(parseAccuracy(game, "black")).toEqual(74.6);
  expect(parseAccuracy(createGame(), "white")).toBeUndefined();
});

describe("opening", () => {
  test.each([
    ["Queens-Pawn-Opening-Mikenas-Defense-2.d5-Ne5", "Queens Pawn Opening Mikenas Defense 2.d5 Ne5"],
    ["Alapin-Sicilian-Defense-2...d6-3.d4-cxd4-4.cxd4", "Alapin Sicilian Defense 2...d6 3.d4 cxd4 4.cxd4"],
    ["Modern-Defense-with-1-d4...3.Bf4-d6-4.e3-Nf6", "Modern Defense with 1 d4...3.Bf4 d6 4.e3 Nf6"],
    ["Indian-Game-2.Bf4-g6", "Indian Game 2.Bf4 g6"],
    ["London-System-3...c6-4.e3", "London System 3...c6 4.e3"],
  ])("should parse %s", (opening, name) => {
    expect(parseGame(createGame({ opening }), "white").opening).toEqual({ name });
  });

  test("should come from the PGN when there is no ECO URL", () => {
    const game = { ...createGame(), eco: undefined };

    expect(parseGame(game, "white").opening).toEqual({ name: "Alapin Sicilian Defense 2...d6 3.d4 cxd4 4.cxd4" });
  });

  test("should have an empty name, which the extension shows as unknown, when the PGN has no ECO URL either", () => {
    const game = { ...createGame(), eco: undefined, pgn: '[Event "Live Chess"]\n\n1. e4 e5 1-0\n' };

    expect(parseGame(game, "white").opening).toEqual({ name: "" });
  });
});

describe("clocks", () => {
  test("should be the seconds left after each of the player's moves", () => {
    const white = parseGame(createGame(), "white").clocks;
    const black = parseGame(createGame({ colour: "black" }), "black").clocks;

    expect(white.slice(0, 4)).toEqual([300, 299, 298.4, 298.3]);
    expect(white).toHaveLength(24);
    expect(black.slice(0, 4)).toEqual([296.4, 294.3, 292.7, 292.4]);
    expect(black).toHaveLength(24);
  });

  test("should parse times over an hour", () => {
    const pgn = "1. e4 {[%clk 1:30:00]} 1... e5 {[%clk 1:29:58.5]}";

    expect(parseGame({ ...createGame(), pgn }, "white").clocks).toEqual([5400]);
    expect(parseGame({ ...createGame(), pgn }, "black").clocks).toEqual([5398.5]);
  });

  test("should be each player's own when the game starts with a move by black", () => {
    const initial_setup = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";
    const pgn = "1... e5 {[%clk 0:09:59.4]} 2. d4 {[%clk 0:09:57.6]} 2... exd4 {[%clk 0:09:54.7]}";
    const game = { ...createGame(), initial_setup, pgn };

    expect(parseGame(game, "white").clocks).toEqual([597.6]);
    expect(parseGame(game, "black").clocks).toEqual([599.4, 594.7]);
  });

  test("should be empty for a game without clocks", () => {
    expect(parseGame({ ...createGame(), pgn: "1. e4 e5 1-0" }, "white").clocks).toEqual([]);
  });
});

describe("increment", () => {
  test.each([
    ["180+2", 2],
    ["300", 0],
    ["1/259200", 0],
  ])("should be parsed from a time control of %s", (timeControl, increment) => {
    expect(parseGame(createGame({ timeControl }), "white").increment).toEqual(increment);
  });

  test("should come from the PGN when there is no time control", () => {
    const game = { ...createGame(), time_control: undefined, pgn: '[TimeControl "600+5"]\n\n1. e4' };

    expect(parseGame(game, "white").increment).toEqual(5);
  });

  test("should be 0 when the PGN has no time control either", () => {
    const game = { ...createGame(), time_control: undefined, pgn: "1. e4" };

    expect(parseGame(game, "white").increment).toEqual(0);
  });
});

test("should parse a real game with an increment", () => {
  const game = chesscomSampleGames()[26];
  expect(game.time_control).toEqual("300+1");

  expect(parseGame(game, "white").clocks.slice(0, 4)).toEqual([300.6, 300.5, 300.9, 301.5]);
  expect(parseGame(game, "black").clocks.slice(0, 4)).toEqual([299.8, 299.4, 299.7, 296.4]);
  expect(parseGame(game, "white").increment).toEqual(1);
});
