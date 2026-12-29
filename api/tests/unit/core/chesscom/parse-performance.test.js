import { parsePerformance } from "@/core/chesscom/parse-performance.js";
import { createGame } from "../../../support/chesscom.js";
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
    const archived = { firstMonth: "2024-08", gamesInBothColours: [] };
    expect(parsePerformance(readJsonFixture("chesscom/stats.json").chess_blitz, [], archived)).toMatchObject({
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

  describe("far above the current one", () => {
    const performance = { ...blitz, last: { ...blitz.last, rating: 1246 }, record: { win: 6, loss: 5, draw: 1 } };
    const archivedGames = ({ rated, untilBest, firstMonth = "2024-08", casual = 0 }) => ({
      firstMonth,
      gamesInBothColours: [
        ...Array.from({ length: rated }, (_, i) =>
          createGame({ endTime: blitz.best.date + (i < untilBest ? -i : i) * 600 }),
        ),
        ...Array.from({ length: casual }, () => createGame({ rated: false, endTime: 1 })),
      ],
    });
    const peak = (archived, chesscom = performance) =>
      parsePerformance(chesscom, [], archivedGames(archived)).highestRating;

    test("should have no highest rating from the player's first month, unless every game was read", () => {
      const archived = { rated: 11, untilBest: 11, firstMonth: "2024-09" };

      expect(peak(archived)).toBeNull();
      expect(peak(archived, blitz)).toBe(1346);
      expect(peak({ ...archived, rated: 12 })).toBe(1346);
      expect(peak({ ...archived, rated: 12, untilBest: 10 })).toBeNull();
    });

    test("should have no highest rating from their first ten rated games at that speed", () => {
      expect(peak({ rated: 12, untilBest: 10 })).toBeNull();
      expect(peak({ rated: 12, untilBest: 10, casual: 5 })).toBeNull();
      expect(peak({ rated: 12, untilBest: 11 })).toBe(1346);
    });

    test("should keep it when there are older rated games, or may be", () => {
      expect(peak({ rated: 11, untilBest: 10, casual: 5 })).toBe(1346);
      expect(peak({ rated: 12, untilBest: 10 }, { ...performance, record: undefined })).toBe(1346);
    });

    test("should keep one that's less than 100 above", () => {
      expect(peak({ rated: 12, untilBest: 1 }, { ...performance, last: { ...blitz.last, rating: 1247 } })).toBe(1346);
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
