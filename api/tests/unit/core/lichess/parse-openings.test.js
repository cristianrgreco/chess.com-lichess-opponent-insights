import { parseOpeningName, parseOpenings } from "@/core/lichess/parse-openings.js";
import { lichessGames } from "../../../support/fixtures.js";

// Lichess omits the winner for draws, represented here by null
const game = (openingName, { winner = "white", status = "resign", accuracy } = {}) => ({
  opening: { name: openingName },
  winner,
  status,
  players: { white: accuracy === undefined ? {} : { analysis: { accuracy } }, black: {} },
});

describe("parseOpeningName", () => {
  test.each([
    ["Slav Defense", { name: "Slav Defense" }],
    ["Caro-Kann Defense: Exchange Variation", { name: "Caro-Kann Defense", variationName: "Exchange Variation" }],
    [
      "Sicilian Defense: Delayed Alapin Variation, with e6",
      { name: "Sicilian Defense", variationName: "Delayed Alapin Variation, with e6" },
    ],
  ])("should parse %s", (openingName, expected) => {
    expect(parseOpeningName(openingName)).toEqual(expected);
  });
});

test("should attach variations to their own opening", () => {
  const games = [game("Sicilian Defense: Najdorf Variation"), game("French Defense: Winawer Variation")];

  const openings = parseOpenings(games, "white");

  expect(openings.map(({ name, variations }) => [name, variations.map((variation) => variation.name)])).toEqual([
    ["Sicilian Defense", ["Najdorf Variation"]],
    ["French Defense", ["Winawer Variation"]],
  ]);
});

test("should count games without a variation towards the opening only", () => {
  const games = [game("Ruy Lopez"), game("Ruy Lopez: Berlin Defense"), game("Ruy Lopez: Berlin Defense")];

  const [opening] = parseOpenings(games, "white");

  expect(opening.insights.numberOfGames).toEqual(3);
  expect(opening.variations).toEqual([expect.objectContaining({ name: "Berlin Defense" })]);
  expect(opening.variations[0].insights.numberOfGames).toEqual(2);
});

test("should average accuracy over games that have it", () => {
  const games = [game("Ruy Lopez", { accuracy: 80 }), game("Ruy Lopez"), game("Ruy Lopez", { accuracy: 90 })];

  expect(parseOpenings(games, "white")[0].insights.accuracy).toEqual(85);
});

test("should not return accuracy when no games have it", () => {
  expect(parseOpenings([game("Ruy Lopez")], "white")[0].insights.accuracy).toBeUndefined();
});

test("should ignore games without an opening", () => {
  const { opening, ...gameWithoutOpening } = game("Ruy Lopez");

  expect(parseOpenings([gameWithoutOpening], "white")).toEqual([]);
});

test("should return results from the point of view of the colour", () => {
  const games = [
    game("Ruy Lopez", { winner: "white", status: "mate" }),
    game("Ruy Lopez", { winner: "black", status: "resign" }),
    game("Ruy Lopez", { winner: null, status: "stalemate" }),
  ];

  const [asWhite] = parseOpenings(games, "white");
  const [asBlack] = parseOpenings(games, "black");

  expect(asWhite.insights.totals).toEqual({ win: 1, lose: 1, draw: 1 });
  expect(asWhite.insights.results).toEqual({ win: { mate: 1 }, lose: { resign: 1 }, draw: { stalemate: 1 } });
  expect(asBlack.insights.results).toEqual({ win: { resign: 1 }, lose: { mate: 1 }, draw: { stalemate: 1 } });
});

describe("real games", () => {
  const openings = parseOpenings(lichessGames(), "white");

  test("should group games by opening, most played first", () => {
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
  });

  test("should return insights for an opening", () => {
    const sicilian = openings.find((opening) => opening.name === "Sicilian Defense");

    expect(sicilian.insights).toEqual({
      numberOfGames: 4,
      results: { win: {}, lose: { resign: 2, outoftime: 1, mate: 1 }, draw: {} },
      totals: { win: 0, lose: 4, draw: 0 },
      accuracy: 63,
    });
  });

  test("should return variations for an opening", () => {
    const italian = openings.find((opening) => opening.name === "Italian Game");
    const ruyLopez = openings.find((opening) => opening.name === "Ruy Lopez");
    const caroKann = openings.find((opening) => opening.name === "Caro-Kann Defense");

    expect(italian.variations.map((variation) => variation.name)).toEqual([
      "Anti-Fried Liver Defense",
      "Giuoco Piano",
      "Giuoco Pianissimo, Normal",
    ]);
    expect(ruyLopez.variations.map((variation) => variation.name)).toEqual([
      "Berlin Defense, Rio Gambit Accepted",
      "Berlin Defense, Anti-Berlin Variation",
    ]);
    expect(caroKann.variations).toEqual([
      {
        name: "Exchange Variation",
        insights: {
          numberOfGames: 2,
          results: { win: { mate: 1 }, lose: { resign: 1 }, draw: {} },
          totals: { win: 1, lose: 1, draw: 0 },
          accuracy: undefined,
        },
      },
    ]);
  });
});
