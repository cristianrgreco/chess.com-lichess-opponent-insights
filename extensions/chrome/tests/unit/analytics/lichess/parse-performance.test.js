import { parsePerformance } from "@/analytics/lichess/parse-performance.js";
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
    currentLosingStreak: 0,
    currentWinningStreak: 0,
    tilt: false,
  });
});

test.each([
  [["win", "win", "lose"], { currentWinningStreak: 2, currentLosingStreak: 0, tilt: false }],
  [["lose", "lose", "win", "lose"], { currentWinningStreak: 0, currentLosingStreak: 2, tilt: false }],
  [["lose", "lose", "lose", "draw"], { currentWinningStreak: 0, currentLosingStreak: 3, tilt: true }],
  [["draw", "win"], { currentWinningStreak: 0, currentLosingStreak: 0, tilt: false }],
  [["win", "win"], { currentWinningStreak: 2, currentLosingStreak: 0, tilt: false }],
])("should count the streak from the games shown, newest first: %j", (results, streak) => {
  expect(parsePerformance(readJsonFixture("lichess/perf-blitz.json"), results)).toEqual(
    expect.objectContaining(streak),
  );
});

test("should handle a player who has never played the game type", () => {
  expect(parsePerformance({ perf: {}, stat: { count: { all: 0 } } })).toEqual({
    lowestRating: null,
    lowestRatingDateTime: null,
    highestRating: null,
    highestRatingDateTime: null,
    currentRating: null,
    totalNumberOfGames: 0,
    totalNumberOfDisconnects: 0,
    currentLosingStreak: 0,
    currentWinningStreak: 0,
    tilt: false,
  });
});
