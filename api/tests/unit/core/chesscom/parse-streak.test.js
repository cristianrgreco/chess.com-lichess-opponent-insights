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
  [[], 0, 0],
  [["win"], 1, 0],
  [["win", "win", "resigned", "win"], 2, 0],
  [["timeout", "resigned", "win", "resigned"], 0, 2],
  [["resigned", "checkmated", "abandoned", "agreed"], 0, 3],
  [["resigned", "agreed", "resigned", "resigned"], 0, 1],
  [["stalemate", "win"], 0, 0],
])("should count how many of the newest games in both colours ended the same: %j", (results, won, lost) => {
  expect(streakOf(results, { lastPlayed: 0 })).toEqual({
    currentWinningStreak: won,
    currentLosingStreak: lost,
    tilt: lost >= 3,
  });
});

test.each([
  ["the newest month is missing", ["win", "resigned"], 0],
  ["a winning streak reaches a missing month", ["win", "win", "resigned"], 2],
  ["a losing streak reaches a missing month", ["resigned", "resigned", "resigned"], 1],
])("should not know the streak when %s", (_, results, gamesBeforeGap) => {
  expect(streakOf(results, { gamesBeforeGap })).toEqual(UNKNOWN);
});

test("should know the streak when it ended before a missing month", () => {
  expect(streakOf(["resigned", "resigned", "resigned", "win"], { gamesBeforeGap: 4 })).toMatchObject({
    currentLosingStreak: 3,
    tilt: true,
  });
});

test("should not know the streak when they have played since the newest game that Chess.com lists", () => {
  expect(streakOf(["win", "win"], { lastPlayed: NEWEST + 60 })).toEqual(UNKNOWN);
  expect(streakOf([], { lastPlayed: NEWEST })).toEqual(UNKNOWN);
});

test("should know the streak when the games are newer than the ratings", () => {
  expect(streakOf(["win", "win"], { lastPlayed: NEWEST - 600 })).toMatchObject({ currentWinningStreak: 2 });
});
