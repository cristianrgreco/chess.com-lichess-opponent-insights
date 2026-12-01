import { parseGameStats } from "@/core/chesscom/parse-game-stats.js";
import { createGame } from "../../../support/chesscom.js";
import { chesscomSampleGames } from "../../../support/fixtures.js";

test("should return number of games", () => {
  const games = [createGame(), createGame({ result: "resigned" })];

  expect(parseGameStats(games, "white").numberOfGames).toEqual(2);
});

test("should return how wins ended as fractions of wins", () => {
  const games = [
    createGame({ result: "win", rivalResult: "checkmated" }),
    createGame({ result: "win", rivalResult: "checkmated" }),
    createGame({ result: "win", rivalResult: "resigned" }),
    createGame({ result: "win", rivalResult: "timeout" }),
    createGame({ result: "win", rivalResult: "abandoned" }),
    createGame({ result: "resigned" }),
  ];

  expect(parseGameStats(games, "white").win).toEqual({ mateRate: 0.4, resignRate: 0.2, outOfTimeRate: 0.2 });
});

test("should return how losses ended as fractions of losses", () => {
  const games = [
    createGame({ result: "checkmated" }),
    createGame({ result: "resigned" }),
    createGame({ result: "resigned" }),
    createGame({ result: "timeout" }),
    createGame({ result: "win", rivalResult: "resigned" }),
  ];

  expect(parseGameStats(games, "white").lose).toEqual({ mateRate: 0.25, resignRate: 0.5, outOfTimeRate: 0.25 });
});

test("should not count the player's own resignations or timeouts as wins", () => {
  const games = [createGame({ result: "resigned" }), createGame({ result: "timeout" })];

  const { win, lose } = parseGameStats(games, "white");

  expect(win).toEqual({ mateRate: null, resignRate: null, outOfTimeRate: null });
  expect(lose).toEqual({ mateRate: 0, resignRate: 0.5, outOfTimeRate: 0.5 });
});

test("should exclude draws", () => {
  const games = [
    createGame({ result: "win", rivalResult: "checkmated" }),
    createGame({ result: "agreed" }),
    createGame({ result: "stalemate" }),
  ];

  const { numberOfGames, win, lose } = parseGameStats(games, "white");

  expect(numberOfGames).toEqual(3);
  expect(win).toEqual({ mateRate: 1, resignRate: 0, outOfTimeRate: 0 });
  expect(lose).toEqual({ mateRate: null, resignRate: null, outOfTimeRate: null });
});

test("should return null rates when there are no games", () => {
  expect(parseGameStats([], "black")).toEqual({
    numberOfGames: 0,
    win: { mateRate: null, resignRate: null, outOfTimeRate: null },
    lose: { mateRate: null, resignRate: null, outOfTimeRate: null },
  });
});

test("should parse stats for real games", () => {
  // 40 games: white won 14 (4 by mate, 5 by resignation, 5 on time), lost 15 (4, 6, 5), drew 11
  const { numberOfGames, win, lose } = parseGameStats(chesscomSampleGames(), "white");

  expect(numberOfGames).toEqual(40);
  expect(win).toEqual({ mateRate: 4 / 14, resignRate: 5 / 14, outOfTimeRate: 5 / 14 });
  expect(lose).toEqual({ mateRate: 4 / 15, resignRate: 6 / 15, outOfTimeRate: 5 / 15 });
});
