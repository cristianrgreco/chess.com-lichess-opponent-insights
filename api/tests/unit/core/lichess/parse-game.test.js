import { didBothMove, parseGame } from "@/core/lichess/parse-game.js";
import { lichessGames } from "../../../support/fixtures.js";

const createGame = (options = {}) => ({
  opening: { name: "Ruy Lopez" },
  winner: "white",
  status: "resign",
  players: { white: {}, black: {} },
  moves: "e4 e5 Nf3 Nc6 Bb5 a6",
  pgn: "",
  ...options,
});

test.each([
  ["white", "mate", { white: "win", black: "lose" }],
  ["black", "outoftime", { white: "lose", black: "win" }],
  [undefined, "stalemate", { white: "draw", black: "draw" }],
])("should parse a game with %s as the winner by %s", (winner, status, results) => {
  const game = createGame({ winner, status });

  expect(parseGame(game, "white")).toMatchObject({ result: results.white, ending: status });
  expect(parseGame(game, "black")).toMatchObject({ result: results.black, ending: status });
});

test.each([
  ["Slav Defense", { name: "Slav Defense" }],
  ["Caro-Kann Defense: Exchange Variation", { name: "Caro-Kann Defense", variationName: "Exchange Variation" }],
  [
    "Sicilian Defense: Delayed Alapin Variation, with e6",
    { name: "Sicilian Defense", variationName: "Delayed Alapin Variation, with e6" },
  ],
])("should parse the opening %s", (name, expected) => {
  expect(parseGame(createGame({ opening: { name } }), "white").opening).toEqual(expected);
});

test("should return the player's own accuracy, if the game was analysed", () => {
  const players = { white: { analysis: { accuracy: 80 } }, black: { analysis: { accuracy: 90 } } };

  expect(parseGame(createGame({ players }), "white").accuracy).toEqual(80);
  expect(parseGame(createGame({ players }), "black").accuracy).toEqual(90);
  expect(parseGame(createGame(), "white").accuracy).toBeUndefined();
});

test("should return the seconds left after each of the player's moves", () => {
  const game = createGame({ clocks: [6000, 6050, 5900, 5500, 5800, 5000] });

  expect(parseGame(game, "white").clocks).toEqual([60, 59, 58]);
  expect(parseGame(game, "black").clocks).toEqual([60.5, 55, 50]);
});

test("should leave out the clock when the game ended, because nobody moved then", () => {
  const game = createGame({ moves: "e4 e5 Nf3", clocks: [6000, 6000, 5900, 1116] });

  expect(parseGame(game, "white").clocks).toEqual([60, 59]);
  expect(parseGame(game, "black").clocks).toEqual([60]);
});

const CLOCK = { initial: 180, increment: 2 };

test.each([
  ["White", { white: 0, black: 2 }],
  ["Black", { white: 2, black: 0 }],
])("should add no increment for %s after going berserk, because they get none", (player, increments) => {
  const pgn = `[Event "≤2000 Blitz Arena"]\n[${player}Berserk "true"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6`;
  const game = createGame({ clock: CLOCK, pgn });

  expect(parseGame(game, "white").increment).toEqual(increments.white);
  expect(parseGame(game, "black").increment).toEqual(increments.black);
});

test("should add the increment for a player who was late in a Swiss game, where the clock runs from the start", () => {
  const game = createGame({ source: "swiss", clock: CLOCK, clocks: [6491, 18003, 6602, 18103] });

  expect(parseGame(game, "white").increment).toEqual(2);
});

test.each([
  ["nobody moved", { opening: undefined, moves: "", status: "noStart" }, false],
  ["the opponent never turned up in an arena", { moves: "e4", status: "noStart" }, false],
  ["the opponent never turned up in a Swiss", { moves: "e4", status: "outoftime" }, false],
  ["both moved", { moves: "e4 e5", status: "outoftime" }, true],
])("should tell whether a game was played when %s", (_, options, expected) => {
  expect(didBothMove(createGame(options))).toEqual(expected);
});

test("should return no clocks and no increment for a game without them", () => {
  expect(parseGame(createGame(), "white")).toMatchObject({ clocks: [], increment: 0 });
});

test("should parse a real game with an increment", () => {
  const { clocks, increment } = parseGame(lichessGames()[0], "white");

  expect(clocks.slice(0, 4)).toEqual([180.03, 180.51, 180.43, 180.99]);
  expect(clocks).toHaveLength(14);
  expect(increment).toEqual(2);
});
