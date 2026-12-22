import { analyseGames } from "@/core/analyse-games.js";
import * as chesscom from "@/core/chesscom/parse-game.js";
import * as lichess from "@/core/lichess/parse-game.js";
import { chesscomSampleGames, lichessGames } from "../../support/fixtures.js";

const CODES = { mate: "checkmated", resign: "resigned", outOfTime: "timeout" };
const NO_RATES = { mateRate: null, resignRate: null, outOfTimeRate: null };

const game = ({ name = "Ruy Lopez", variationName, ...options } = {}) => ({
  result: "win",
  ending: "resigned",
  opening: { name, variationName },
  clocks: [],
  increment: 0,
  ...options,
});

const win = (ending, options) => game({ result: "win", ending, ...options });
const loss = (ending, options) => game({ result: "lose", ending, ...options });
const draw = (ending, options) => game({ result: "draw", ending, ...options });

const analyse = (...games) => analyseGames(games, CODES);

describe("stats", () => {
  test("should return how wins and losses ended as fractions of wins and of losses", () => {
    const { stats } = analyse(
      win("checkmated"),
      win("checkmated"),
      win("resigned"),
      win("timeout"),
      win("abandoned"),
      loss("checkmated"),
      loss("resigned"),
      loss("resigned"),
      loss("timeout"),
      draw("agreed"),
    );

    expect(stats).toEqual({
      numberOfGames: 10,
      win: { mateRate: 0.4, resignRate: 0.2, outOfTimeRate: 0.2 },
      lose: { mateRate: 0.25, resignRate: 0.5, outOfTimeRate: 0.25 },
    });
  });

  test("should return null rates when there are no wins or no losses", () => {
    expect(analyse(win("checkmated"), draw("stalemate")).stats.lose).toEqual(NO_RATES);
    expect(analyse(loss("checkmated"), draw("stalemate")).stats.win).toEqual(NO_RATES);
  });
});

test("should return the result of each game, in the same order", () => {
  expect(analyse(loss(), win(), draw(), loss()).results).toEqual(["lose", "win", "draw", "lose"]);
});

test("should return the move times of each game, adding back the increment", () => {
  const { moveTimes } = analyse(game({ clocks: [180, 181, 175], increment: 2 }), game(), game({ clocks: [60, 55] }));

  expect(moveTimes).toEqual([
    [
      [180, 1],
      [181, 8],
    ],
    [],
    [[60, 5]],
  ]);
});

test("should return nothing for a player without games", () => {
  expect(analyse()).toEqual({
    stats: { numberOfGames: 0, win: NO_RATES, lose: NO_RATES },
    results: [],
    openings: [],
    moveTimes: [],
  });
});

describe("openings", () => {
  test("should be sorted by number of games, then by which came first", () => {
    const names = ["Italian Game", "Slav Defense", "Ruy Lopez", "Ruy Lopez"];

    const { openings } = analyse(...names.map((name) => game({ name })));

    expect(openings.map(({ name, insights }) => [name, insights.numberOfGames])).toEqual([
      ["Ruy Lopez", 2],
      ["Italian Game", 1],
      ["Slav Defense", 1],
    ]);
  });

  test("should count each result and how it came about", () => {
    const { openings } = analyse(
      win("timeout"),
      win("checkmated"),
      win("checkmated"),
      loss("resigned"),
      draw("stalemate"),
      draw("agreed"),
    );

    expect(openings).toEqual([
      {
        name: "Ruy Lopez",
        insights: {
          numberOfGames: 6,
          totals: { win: 3, lose: 1, draw: 2 },
          results: { win: { timeout: 1, checkmated: 2 }, lose: { resigned: 1 }, draw: { stalemate: 1, agreed: 1 } },
        },
        variations: [],
      },
    ]);
  });

  test("should keep each variation with its own opening, most played first", () => {
    const { openings } = analyse(
      game({ name: "Sicilian Defense", variationName: "Najdorf Variation" }),
      game({ name: "Sicilian Defense", variationName: "Exchange Variation" }),
      game({ name: "Sicilian Defense", variationName: "Exchange Variation" }),
      game({ name: "French Defense", variationName: "Exchange Variation" }),
    );

    expect(
      openings.map(({ name, variations }) => [
        name,
        variations.map((variation) => [variation.name, variation.insights.numberOfGames]),
      ]),
    ).toEqual([
      [
        "Sicilian Defense",
        [
          ["Exchange Variation", 2],
          ["Najdorf Variation", 1],
        ],
      ],
      ["French Defense", [["Exchange Variation", 1]]],
    ]);
  });

  test("should count games without a variation towards the opening only", () => {
    const { openings } = analyse(win("resigned"), loss("timeout", { variationName: "Berlin Defense" }));

    expect(openings[0].insights.numberOfGames).toEqual(2);
    expect(openings[0].variations).toEqual([
      {
        name: "Berlin Defense",
        insights: {
          numberOfGames: 1,
          totals: { win: 0, lose: 1, draw: 0 },
          results: { win: {}, lose: { timeout: 1 }, draw: {} },
        },
      },
    ]);
  });

  test("should average the accuracy of the games that have it", () => {
    const { openings } = analyse(
      game({ accuracy: 80 }),
      game(),
      game({ accuracy: 90 }),
      game({ name: "Slav Defense" }),
    );

    expect(openings.map(({ insights }) => insights.accuracy)).toEqual([85, undefined]);
  });
});

describe("real games", () => {
  const analyseReal = ({ parseGame, ENDING_CODES }, games) =>
    analyseGames(
      games.map((aGame) => parseGame(aGame, "white")),
      ENDING_CODES,
    );

  test("should return stats for Chess.com games", () => {
    expect(analyseReal(chesscom, chesscomSampleGames()).stats).toEqual({
      numberOfGames: 40,
      win: { mateRate: 4 / 14, resignRate: 5 / 14, outOfTimeRate: 5 / 14 },
      lose: { mateRate: 4 / 15, resignRate: 6 / 15, outOfTimeRate: 5 / 15 },
    });
  });

  test("should return openings for Lichess games", () => {
    const { openings } = analyseReal(lichess, lichessGames());
    const find = (name) => openings.find((opening) => opening.name === name);

    expect(openings.map((opening) => [opening.name, opening.insights.numberOfGames])).toEqual([
      ["Sicilian Defense", 4],
      ["Italian Game", 3],
      ["Ruy Lopez", 3],
      ["Caro-Kann Defense", 2],
      ["Bishop's Opening", 1],
      ["Slav Defense", 1],
      ["King's Gambit Declined", 1],
      ["Philidor Defense", 1],
      ["Scotch Game", 1],
      ["Ponziani Opening", 1],
      ["English Opening", 1],
      ["King's Gambit Accepted", 1],
    ]);
    expect(find("Sicilian Defense").insights).toEqual({
      numberOfGames: 4,
      results: { win: {}, lose: { resign: 2, outoftime: 1, mate: 1 }, draw: {} },
      totals: { win: 0, lose: 4, draw: 0 },
      accuracy: 63,
    });
    expect(find("Italian Game").variations.map(({ name }) => name)).toEqual([
      "Anti-Fried Liver Defense",
      "Giuoco Piano",
      "Giuoco Pianissimo, Normal",
    ]);
    expect(find("Caro-Kann Defense").variations).toEqual([
      {
        name: "Exchange Variation",
        insights: {
          numberOfGames: 2,
          results: { win: { mate: 1 }, lose: { resign: 1 }, draw: {} },
          totals: { win: 1, lose: 1, draw: 0 },
        },
      },
    ]);
  });
});
