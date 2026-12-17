import { parseOpenings } from "@/analytics/chesscom/parse-openings.js";
import { createGame } from "../../../support/chesscom.js";

const gameWithOpening = (opening, options = {}) => createGame({ opening, ...options });

test("should parse opening names", () => {
  const games = [
    gameWithOpening("Queens-Pawn-Opening-Mikenas-Defense-2.d5-Ne5"),
    gameWithOpening("Alapin-Sicilian-Defense-2...d6-3.d4-cxd4-4.cxd4"),
    gameWithOpening("Modern-Defense-with-1-d4...3.Bf4-d6-4.e3-Nf6"),
    gameWithOpening("Indian-Game-2.Bf4-g6"),
    gameWithOpening("London-System-3...c6-4.e3"),
  ];

  expect(parseOpenings(games, "white").map((opening) => opening.name)).toEqual([
    "Queens Pawn Opening Mikenas Defense 2.d5 Ne5",
    "Alapin Sicilian Defense 2...d6 3.d4 cxd4 4.cxd4",
    "Modern Defense with 1 d4...3.Bf4 d6 4.e3 Nf6",
    "Indian Game 2.Bf4 g6",
    "London System 3...c6 4.e3",
  ]);
});

test("should parse the opening name from the PGN when there is no ECO URL", () => {
  const game = { ...gameWithOpening("Queens-Pawn-Opening"), eco: undefined };

  expect(parseOpenings([game], "white")[0].name).toEqual("Alapin Sicilian Defense 2...d6 3.d4 cxd4 4.cxd4");
});

test("should parse number of games per opening", () => {
  const games = [gameWithOpening("Queens-Pawn-Opening"), gameWithOpening("Queens-Pawn-Opening")];

  const openings = parseOpenings(games, "white");

  expect(openings).toHaveLength(1);
  expect(openings[0].insights.numberOfGames).toEqual(2);
});

test("should always return empty variations", () => {
  expect(parseOpenings([gameWithOpening("Queens-Pawn-Opening")], "white")[0].variations).toEqual([]);
});

test("should return totals", () => {
  const games = [
    gameWithOpening("Queens-Pawn-Opening", { result: "win" }),
    gameWithOpening("Queens-Pawn-Opening", { result: "checkmated" }),
    gameWithOpening("Queens-Pawn-Opening", { result: "stalemate" }),
  ];

  expect(parseOpenings(games, "white")[0].insights.totals).toEqual({ win: 1, lose: 1, draw: 1 });
});

test("should return totals for black", () => {
  const games = [
    gameWithOpening("Queens-Pawn-Opening", { colour: "black", result: "win" }),
    gameWithOpening("Queens-Pawn-Opening", { colour: "black", result: "win" }),
    gameWithOpening("Queens-Pawn-Opening", { colour: "black", result: "timeout" }),
  ];

  expect(parseOpenings(games, "black")[0].insights.totals).toEqual({ win: 2, lose: 1, draw: 0 });
});

test("should be sorted by number of games descending", () => {
  const games = [
    gameWithOpening("Kings-Pawn-Opening"),
    gameWithOpening("Queens-Pawn-Opening"),
    gameWithOpening("Queens-Pawn-Opening"),
  ];

  expect(parseOpenings(games, "white").map((opening) => opening.insights.numberOfGames)).toEqual([2, 1]);
});

test("should return breakdown of wins", () => {
  const games = [
    gameWithOpening("Queens-Pawn-Opening", { result: "win", rivalResult: "timeout" }),
    gameWithOpening("Queens-Pawn-Opening", { result: "win", rivalResult: "checkmated" }),
  ];

  expect(parseOpenings(games, "white")[0].insights.results.win).toEqual({ timeout: 1, checkmated: 1 });
});

test("should return breakdown of losses", () => {
  const games = [
    gameWithOpening("Queens-Pawn-Opening", { result: "timeout" }),
    gameWithOpening("Queens-Pawn-Opening", { result: "checkmated" }),
  ];

  expect(parseOpenings(games, "white")[0].insights.results.lose).toEqual({ timeout: 1, checkmated: 1 });
});

test("should return breakdown of draws", () => {
  const games = ["stalemate", "agreed", "insufficient", "50move", "timevsinsufficient"].map((result) =>
    gameWithOpening("Queens-Pawn-Opening", { result }),
  );

  expect(parseOpenings(games, "white")[0].insights.results.draw).toEqual({
    stalemate: 1,
    agreed: 1,
    insufficient: 1,
    "50move": 1,
    timevsinsufficient: 1,
  });
});
