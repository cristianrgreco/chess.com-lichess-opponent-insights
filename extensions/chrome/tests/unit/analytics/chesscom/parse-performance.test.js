import { parsePerformance } from "@/analytics/chesscom/parse-performance.js";
import { createGame } from "../../../support/chesscom.js";
import { readJsonFixture } from "../../../support/fixtures.js";

const statsResponse = {
  chess_blitz: {
    last: { rating: 1284, date: 1726599068, rd: 98 },
    best: { rating: 1346, date: 1726171613, game: "https://www.chess.com/game/live/84229755459" },
    record: { win: 99, loss: 45, draw: 2 },
  },
};

const win = () => createGame({ result: "win" });
const loss = () => createGame({ result: "resigned" });
const draw = () => createGame({ result: "agreed" });

describe("ratings", () => {
  test("should parse ratings", () => {
    const performance = parsePerformance(statsResponse, [win()], "blitz", "white");

    expect(performance).toEqual(
      expect.objectContaining({
        lowestRating: 1186,
        lowestRatingDateTime: null,
        highestRating: 1346,
        highestRatingDateTime: "2024-09-12T20:06:53.000Z",
        currentRating: 1284,
      }),
    );
  });

  test("should parse ratings from a real response", () => {
    const performance = parsePerformance(readJsonFixture("chesscom/stats.json"), [], "blitz", "white");

    expect(performance).toEqual(
      expect.objectContaining({
        lowestRating: 1003,
        highestRating: 1346,
        highestRatingDateTime: "2024-09-12T20:06:53.000Z",
        currentRating: 1128,
      }),
    );
  });

  test("should set highest rating to current rating + rating deviation if there is no best rating", () => {
    const withoutBest = { ...statsResponse.chess_blitz, best: undefined };

    const performance = parsePerformance({ chess_blitz: withoutBest }, [], "blitz", "white");

    expect(performance).toEqual(
      expect.objectContaining({
        lowestRating: 1186,
        highestRating: 1382,
        highestRatingDateTime: "2024-09-17T18:51:08.000Z",
        currentRating: 1284,
      }),
    );
  });

  test("should handle where there is no last performance", () => {
    const performance = parsePerformance(
      { chess_blitz: { record: { win: 1, loss: 0, draw: 0 } } },
      [],
      "blitz",
      "white",
    );

    expect(performance).toEqual(
      expect.objectContaining({
        lowestRating: null,
        highestRating: null,
        highestRatingDateTime: null,
        currentRating: null,
      }),
    );
  });

  test("should handle where the player has never played the game type", () => {
    expect(parsePerformance({}, [], "blitz", "white")).toEqual({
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

describe("disconnects", () => {
  test("should count disconnects over the games analysed", () => {
    const games = [createGame({ result: "abandoned" }), win(), createGame({ result: "abandoned" }), loss()];

    const { totalNumberOfDisconnects, totalNumberOfGames } = parsePerformance(statsResponse, games, "blitz", "white");

    expect(totalNumberOfDisconnects).toEqual(2);
    expect(totalNumberOfGames).toEqual(4);
  });

  test("should not count the other player's disconnects", () => {
    const games = [createGame({ result: "win", rivalResult: "abandoned" })];

    expect(parsePerformance(statsResponse, games, "blitz", "white").totalNumberOfDisconnects).toEqual(0);
  });
});

describe("streaks", () => {
  test.each([
    { games: [], winning: 0, losing: 0, tilt: false },
    { games: [win()], winning: 1, losing: 0, tilt: false },
    { games: [win(), win(), loss(), win()], winning: 2, losing: 0, tilt: false },
    { games: [loss(), loss(), win()], winning: 0, losing: 2, tilt: false },
    { games: [loss(), loss(), loss(), win()], winning: 0, losing: 3, tilt: true },
    { games: [loss(), draw(), loss(), loss()], winning: 0, losing: 1, tilt: false },
    { games: [draw(), win()], winning: 0, losing: 0, tilt: false },
    { games: [createGame({ result: "abandoned" }), loss()], winning: 0, losing: 2, tilt: false },
  ])("should parse streaks for $games.length games", ({ games, winning, losing, tilt }) => {
    const performance = parsePerformance(statsResponse, games, "blitz", "white");

    expect(performance.currentWinningStreak).toEqual(winning);
    expect(performance.currentLosingStreak).toEqual(losing);
    expect(performance.tilt).toEqual(tilt);
  });

  test.each([
    { name: "the newest games are missing", games: [win(), loss()], gamesBeforeGap: 0 },
    { name: "a winning streak reaches the gap", games: [win(), win(), loss()], gamesBeforeGap: 2 },
    { name: "a losing streak reaches the gap", games: [loss(), loss(), loss()], gamesBeforeGap: 1 },
    { name: "there are no games", games: [], gamesBeforeGap: 0 },
  ])("should not know the streak when $name", ({ games, gamesBeforeGap }) => {
    const performance = parsePerformance(statsResponse, games, "blitz", "white", gamesBeforeGap);

    expect(performance).toMatchObject({ currentWinningStreak: null, currentLosingStreak: null, tilt: false });
  });

  test("should know the streak when it ended before the gap", () => {
    const games = [loss(), loss(), loss(), win(), win()];

    const performance = parsePerformance(statsResponse, games, "blitz", "white", 4);

    expect(performance).toMatchObject({ currentWinningStreak: 0, currentLosingStreak: 3, tilt: true });
  });
});
