import { parseStreak } from "@/core/chesscom/parse-streak.js";
import { createGame } from "../../../support/chesscom.js";

const NEWEST = 1767225600;
const UNKNOWN = { currentWinningStreak: null, currentLosingStreak: null, tilt: false };

const newestFirst = (...results) =>
  results.map((result, i) =>
    createGame({ result, username: "Opponent", colour: i % 2 ? "white" : "black", endTime: NEWEST - i * 600 }),
  );

const streakOf = (results, { gamesBeforeGap = Infinity, lastPlayed = NEWEST } = {}) =>
  parseStreak({ gamesInBothColours: newestFirst(...results), gamesBeforeGap }, "opponent", lastPlayed);

test.each([
  [["win", "win", "resigned", "win"], { currentWinningStreak: 2, currentLosingStreak: 0, tilt: false }],
  [["resigned", "checkmated", "abandoned", "agreed"], { currentWinningStreak: 0, currentLosingStreak: 3, tilt: true }],
  [["stalemate", "win"], { currentWinningStreak: 0, currentLosingStreak: 0, tilt: false }],
])("should count how many of the newest games in both colours ended the same: %j", (results, streak) => {
  expect(streakOf(results)).toEqual(streak);
});

test("should not know the streak when it reaches a missing month", () => {
  expect(streakOf(["win", "win", "resigned"], { gamesBeforeGap: 2 })).toEqual(UNKNOWN);
});

test("should not know the streak when they have played since the newest game that Chess.com lists", () => {
  expect(streakOf(["win", "win"], { lastPlayed: NEWEST + 60 })).toEqual(UNKNOWN);
  expect(streakOf([], { lastPlayed: NEWEST })).toEqual(UNKNOWN);
});

test.each([
  ["the games are newer than the ratings", NEWEST - 600],
  ["the ratings do not say when they last played", undefined],
])("should know the streak when %s", (_, lastPlayed) => {
  const gamesInBothColours = newestFirst("win", "win");
  expect(parseStreak({ gamesInBothColours, gamesBeforeGap: Infinity }, "opponent", lastPlayed)).toMatchObject({
    currentWinningStreak: 2,
  });
});
