import { parsePerformance } from "@/core/chesscom/parse-performance.js";
import { readJsonFixture } from "../../../support/fixtures.js";

const blitz = {
  last: { rating: 1284, date: 1726599068, rd: 98 },
  best: { rating: 1346, date: 1726171613, game: "https://www.chess.com/game/live/84229755459" },
  record: { win: 99, loss: 45, draw: 2 },
};

const win = { result: "win", ending: "resigned" };
const loss = { result: "lose", ending: "resigned" };

describe("ratings", () => {
  test("should parse ratings", () => {
    expect(parsePerformance(blitz, [])).toMatchObject({
      lowestRating: 1186,
      lowestRatingDateTime: null,
      highestRating: 1346,
      highestRatingDateTime: "2024-09-12T20:06:53.000Z",
      currentRating: 1284,
    });
  });

  test("should parse ratings from a real response", () => {
    expect(parsePerformance(readJsonFixture("chesscom/stats.json").chess_blitz, [])).toMatchObject({
      lowestRating: 1003,
      highestRating: 1346,
      highestRatingDateTime: "2024-09-12T20:06:53.000Z",
      currentRating: 1128,
    });
  });

  test("should set highest rating to current rating + rating deviation if there is no best rating", () => {
    expect(parsePerformance({ ...blitz, best: undefined }, [])).toMatchObject({
      lowestRating: 1186,
      highestRating: 1382,
      highestRatingDateTime: "2024-09-17T18:51:08.000Z",
      currentRating: 1284,
    });
  });

  test("should handle where there is no last performance", () => {
    expect(parsePerformance({ record: { win: 1, loss: 0, draw: 0 } }, [])).toMatchObject({
      lowestRating: null,
      highestRating: null,
      highestRatingDateTime: null,
      currentRating: null,
    });
  });

  test("should handle where the player has never played the game type", () => {
    expect(parsePerformance(undefined, [])).toEqual({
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
});

test("should count the player's own disconnects over the games analysed", () => {
  const lostByLeaving = { result: "lose", ending: "abandoned" };
  const wonByRivalLeaving = { result: "win", ending: "abandoned" };

  expect(parsePerformance(blitz, [lostByLeaving, win, lostByLeaving, wonByRivalLeaving, loss])).toMatchObject({
    totalNumberOfDisconnects: 2,
    totalNumberOfGames: 5,
  });
});

test("should describe the streak, unless it could be longer than the games fetched", () => {
  const games = [loss, loss, loss, win];

  expect(parsePerformance(blitz, games)).toMatchObject({ currentLosingStreak: 3, tilt: true });
  expect(parsePerformance(blitz, games, 3)).toMatchObject({ currentLosingStreak: null, tilt: false });
});
