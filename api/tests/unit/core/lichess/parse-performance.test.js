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
    currentLosingStreak: 2,
    currentWinningStreak: 0,
    tilt: false,
  });
});

test("should not know the streak when Lichess has not worked out the player's stats, and says 0 for all of them", () => {
  const resultStreak = { win: { cur: { v: 0 }, max: { v: 0 } }, loss: { cur: { v: 0 }, max: { v: 0 } } };

  expect(parsePerformance({ perf: {}, stat: { count: { all: 0 }, resultStreak } })).toEqual({
    lowestRating: null,
    lowestRatingDateTime: null,
    highestRating: null,
    highestRatingDateTime: null,
    currentRating: null,
    totalNumberOfGames: 0,
    totalNumberOfDisconnects: 0,
    currentLosingStreak: null,
    currentWinningStreak: null,
    tilt: false,
  });
});
