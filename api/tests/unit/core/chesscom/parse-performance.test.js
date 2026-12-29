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

  test("should have no highest rating when Chess.com has no best rating", () => {
    expect(parsePerformance({ ...blitz, best: undefined }, [])).toMatchObject({
      lowestRating: 1186,
      highestRating: null,
      highestRatingDateTime: null,
      currentRating: 1284,
    });
  });

  test("should have no highest rating when the best win is below the current rating", () => {
    const last = { rating: 400, date: 1798309700 };
    const best = { ...blitz.best, rating: 376 };

    expect(parsePerformance({ ...blitz, last, best }, [])).toMatchObject({
      highestRating: null,
      highestRatingDateTime: null,
      currentRating: 400,
    });
    expect(parsePerformance({ ...blitz, last, best: { ...best, rating: 400 } }, [])).toMatchObject({
      highestRating: 400,
    });
  });

  test("should have no highest rating when it's from the player's first month, far above the current one", () => {
    const last = { ...blitz.last, rating: 1240 };

    expect(parsePerformance({ ...blitz, last }, [], "2024-09")).toMatchObject({
      highestRating: null,
      highestRatingDateTime: null,
      currentRating: 1240,
    });
    expect(parsePerformance({ ...blitz, last }, [], "2024-08")).toMatchObject({ highestRating: 1346 });
    expect(parsePerformance(blitz, [], "2024-09")).toMatchObject({ highestRating: 1346 });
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
