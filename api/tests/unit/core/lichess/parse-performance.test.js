import { parsePerformance } from "@/core/lichess/parse-performance.js";
import { readJsonFixture } from "../../../support/fixtures.js";

test("should parse a real performance response", () => {
  expect(parsePerformance(readJsonFixture("lichess/perf-blitz.json"))).toEqual({
    lowestRating: 1115,
    lowestRatingDateTime: "2021-03-10T22:15:05.253Z",
    highestRating: 1638,
    highestRatingDateTime: "2023-07-28T18:31:41.865Z",
    currentRating: 1469.51,
    totalNumberOfGames: 9439,
    totalNumberOfDisconnects: 72,
  });
});

test.each([
  [1500.9, 1500, 1500],
  [2565.75, 2525, null],
])("with a rating of %d and a highest of %d, should return %j as the highest", (rating, highest, expected) => {
  const { highestRating, highestRatingDateTime } = parsePerformance({
    perf: { glicko: { rating } },
    stat: { highest: { int: highest, at: "2021-02-10T11:33:59.752Z" } },
  });

  expect(highestRating).toEqual(expected);
  expect(highestRatingDateTime).toEqual(expected && "2021-02-10T11:33:59.752Z");
});

test("should have no ratings when Lichess has not worked out the player's stats, and says 0 for all of them", () => {
  expect(parsePerformance({ perf: {}, stat: { count: { all: 0 } } })).toEqual({
    lowestRating: null,
    lowestRatingDateTime: null,
    highestRating: null,
    highestRatingDateTime: null,
    currentRating: null,
    totalNumberOfGames: 0,
    totalNumberOfDisconnects: 0,
  });
});
