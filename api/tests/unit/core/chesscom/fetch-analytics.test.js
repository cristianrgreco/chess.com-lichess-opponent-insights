import { fetchAnalytics } from "@/core/chesscom/fetch-analytics.js";
import { timeouts } from "@/core/upstream.js";
import {
  CHESSCOM_PLAYER,
  createGame,
  mockChesscomGames,
  mockChesscomMonths,
  mockChesscomPlayer,
} from "../../../support/chesscom.js";
import { expectValidAnalytics } from "../../../support/expect-valid-analytics.js";
import { stallFetch } from "../../../support/stall-fetch.js";

test("should return analytics for the player's games as white", async () => {
  const chesscom = mockChesscomPlayer();

  const analytics = await fetchAnalytics(CHESSCOM_PLAYER, "blitz", "white");

  expectValidAnalytics(analytics);
  expect(analytics.performance).toEqual({
    lowestRating: 1003,
    lowestRatingDateTime: null,
    highestRating: 1346,
    highestRatingDateTime: "2024-09-12T20:06:53.000Z",
    currentRating: 1128,
    totalNumberOfGames: 5,
    totalNumberOfDisconnects: 1,
    currentLosingStreak: 5,
    currentWinningStreak: 0,
    tilt: false,
  });
  expect(analytics.latestPuzzleRating).toEqual({ date: "2021-01-03T13:00:45.000Z", value: 1739 });
  expect(analytics.games.stats).toEqual({
    numberOfGames: 5,
    win: { mateRate: 0, resignRate: 1, outOfTimeRate: 0 },
    lose: { mateRate: 0.5, resignRate: 0.25, outOfTimeRate: 0 },
  });
  expect(analytics.games.results).toEqual(["lose", "lose", "win", "lose", "lose"]);
  expect(analytics.games.openings).toHaveLength(5);
  expect(analytics.games.openings[0]).toEqual({
    name: "Queens Pawn Opening 1...d6 2.Bf4",
    insights: {
      numberOfGames: 1,
      results: { win: {}, lose: { checkmated: 1 }, draw: {} },
      totals: { win: 0, lose: 1, draw: 0 },
    },
    variations: [],
  });
  expect(analytics.games.moveTimes).toHaveLength(5);
  expect(chesscom.isDone()).toBe(true);
});

test("should return analytics for the player's games as black", async () => {
  mockChesscomPlayer();

  const analytics = await fetchAnalytics(CHESSCOM_PLAYER, "blitz", "black");

  expectValidAnalytics(analytics);
  expect(analytics.games.stats).toEqual({
    numberOfGames: 6,
    win: { mateRate: 0, resignRate: 0.5, outOfTimeRate: 0.5 },
    lose: { mateRate: 0.25, resignRate: 0.75, outOfTimeRate: 0 },
  });
  expect(analytics.performance).toEqual(
    expect.objectContaining({
      totalNumberOfGames: 6,
      totalNumberOfDisconnects: 0,
      currentLosingStreak: 5,
      tilt: false,
    }),
  );
});

test("should return analytics for the other games, without a streak, when the newest archive is missing", async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  mockChesscomPlayer({ missingMonths: ["2026/01"] });

  const analytics = await fetchAnalytics(CHESSCOM_PLAYER, "blitz", "white");

  expect(analytics.games.stats.numberOfGames).toEqual(4);
  expect(analytics.performance).toMatchObject({
    currentRating: 1128,
    totalNumberOfGames: 4,
    currentLosingStreak: null,
    currentWinningStreak: null,
  });
});

test("should look at the player's 64 newest games", async () => {
  const games = Array.from({ length: 70 }, (_, i) =>
    createGame({ username: CHESSCOM_PLAYER, endTime: i, opening: `Opening-${i}` }),
  );
  mockChesscomGames(games);

  const analytics = await fetchAnalytics(CHESSCOM_PLAYER, "blitz", "white");

  expect(analytics.games.openings.map(({ name }) => name)).toEqual(
    Array.from({ length: 64 }, (_, i) => `Opening ${69 - i}`),
  );
});

test.each([
  ["counts more rated games than the newest month has", { chess_blitz: { record: { win: 5, loss: 4, draw: 2 } } }, 11],
  ["counts as many rated games as the newest month has", { chess_blitz: { record: { win: 5, loss: 4, draw: 1 } } }, 10],
  ["has no rated games at this speed", { chess_rapid: { record: { win: 9, loss: 9, draw: 9 } } }, 10],
  ["does not count the games", { chess_blitz: { last: { rating: 1500, rd: 50, date: 1 } } }, 11],
])("should read the months that are needed when Chess.com %s", async (_, stats, numberOfGames) => {
  const gamesOf = (length) => Array.from({ length }, () => createGame({ username: CHESSCOM_PLAYER }));
  mockChesscomMonths({ "2026/02": gamesOf(10), "2026/01": gamesOf(1) }, stats);

  const { games } = await fetchAnalytics(CHESSCOM_PLAYER, "blitz", "white");

  expect(games.stats.numberOfGames).toEqual(numberOfGames);
});

test("should average the player's accuracy over their games in both colours", async () => {
  mockChesscomGames([
    createGame({ username: CHESSCOM_PLAYER, accuracies: { white: 90, black: 10 } }),
    createGame({ username: CHESSCOM_PLAYER, accuracies: { white: 10, black: 70 }, colour: "black" }),
    createGame({ username: CHESSCOM_PLAYER }),
  ]);

  const analytics = await fetchAnalytics(CHESSCOM_PLAYER, "blitz", "white");

  expectValidAnalytics(analytics);
  expect(analytics.games.accuracy).toEqual({ average: 80, numberOfGames: 2 });
  expect(analytics.games.stats.numberOfGames).toEqual(2);
});

test("should count the streak over the player's games in both colours", async () => {
  mockChesscomGames([
    createGame({ username: CHESSCOM_PLAYER, result: "resigned", endTime: 1 }),
    createGame({ username: CHESSCOM_PLAYER, result: "win", colour: "black", endTime: 2 }),
    createGame({ username: CHESSCOM_PLAYER, result: "resigned", endTime: 3 }),
    createGame({ username: CHESSCOM_PLAYER, result: "checkmated", endTime: 4 }),
  ]);

  const { games, performance } = await fetchAnalytics(CHESSCOM_PLAYER, "blitz", "white");

  expect(games.results).toEqual(["lose", "lose", "lose"]);
  expect(performance).toMatchObject({ currentLosingStreak: 2, currentWinningStreak: 0, tilt: false });
});

test.each([
  ["just now", 60, true],
  ["yesterday", 24 * 60 * 60, false],
])("should only call three losses in a row tilt when the last one was recent: %s", async (_, secondsAgo, tilt) => {
  const lost = (gamesAgo) => Math.floor(Date.now() / 1000) - secondsAgo - gamesAgo * 300;
  mockChesscomGames(
    [2, 1, 0].map((i) => createGame({ username: CHESSCOM_PLAYER, result: "resigned", endTime: lost(i) })),
  );

  const { performance } = await fetchAnalytics(CHESSCOM_PLAYER, "blitz", "white");

  expect(performance).toMatchObject({ currentLosingStreak: 3, tilt });
});

test("should have no peak when it's from before Chess.com knew the player's level", async () => {
  const chess_blitz = {
    last: { rating: 640, rd: 50, date: 700 },
    best: { rating: 1190, date: Date.parse("2025-11-04T10:00:00Z") / 1000 },
  };
  const game = createGame({ username: CHESSCOM_PLAYER });
  mockChesscomMonths({ "2025/11": [game], "2026/01": [game] }, { chess_blitz });

  const { performance } = await fetchAnalytics(CHESSCOM_PLAYER, "blitz", "white");

  expect(performance).toMatchObject({ currentRating: 640, highestRating: null, highestRatingDateTime: null });
});

test("should have no peak from the first games of a speed that they took up later", async () => {
  const start = Date.parse("2026-01-04T10:00:00Z") / 1000;
  const chess_bullet = {
    last: { rating: 640, rd: 50, date: start + 11 * 300 },
    best: { rating: 1190, date: start + 300 },
    record: { win: 12, loss: 0, draw: 0 },
  };
  const bullet = Array.from({ length: 12 }, (_, i) =>
    createGame({ username: CHESSCOM_PLAYER, gameType: "bullet", endTime: start + i * 300 }),
  );
  mockChesscomMonths({ "2025/11": [createGame({ username: CHESSCOM_PLAYER })], "2026/01": bullet }, { chess_bullet });

  const { performance } = await fetchAnalytics(CHESSCOM_PLAYER, "bullet", "white");

  expect(performance).toMatchObject({ currentRating: 640, highestRating: null });
});

test("should have no streak when Chess.com's ratings know of a later game than its months do", async () => {
  const games = [createGame({ username: CHESSCOM_PLAYER, endTime: 100 })];
  mockChesscomGames(games, { chess_blitz: { last: { rating: 1500, rd: 50, date: 700 } } });

  const { performance } = await fetchAnalytics(CHESSCOM_PLAYER, "blitz", "white");

  expect(performance).toMatchObject({ currentRating: 1500, currentLosingStreak: null, currentWinningStreak: null });
});

test("should have no streak on a rematch, when Chess.com's ratings and months are both from before the last game", async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  const games = [createGame({ username: CHESSCOM_PLAYER, endTime: 100 })];
  mockChesscomGames(games, { chess_blitz: { last: { rating: 1500, rd: 50, date: 100 } } }, 300);

  const { games: analysed, performance } = await fetchAnalytics(CHESSCOM_PLAYER, "blitz", "white");

  expect(analysed.results).toEqual(["win"]);
  expect(performance).toMatchObject({ currentRating: 1500, currentLosingStreak: null, currentWinningStreak: null });
  expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/^No streak: .* is 300 s old$/));
});

test("should have a streak in daily games, whose ratings are as new as their last move in any game", async () => {
  const games = [createGame({ username: CHESSCOM_PLAYER, gameType: "daily", endTime: 100 })];
  mockChesscomGames(games, { chess_daily: { last: { rating: 1500, rd: 50, date: 700 } } });

  const { performance } = await fetchAnalytics(CHESSCOM_PLAYER, "daily", "white");

  expect(performance).toMatchObject({ currentWinningStreak: 1, currentLosingStreak: 0 });
});

describe("without stats", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  test.each([
    [
      "has none for the player",
      (chesscom) => chesscom.get("/stats").reply(404, { code: 0, message: "An internal error has occurred." }),
    ],
    ["limits the rate of requests", (chesscom) => chesscom.get("/stats").reply(429, "<!doctype html>")],
    ["is down", (chesscom) => chesscom.get("/stats").reply(502, "<!doctype html>")],
    ["cannot be reached", (chesscom) => chesscom.get("/stats").replyWithError("connection reset")],
    [
      "responds with something unexpected",
      (chesscom) => chesscom.get("/stats").reply(200, "<html>Just a moment...</html>"),
    ],
    [
      "takes too long to respond",
      () => {
        timeouts.chesscomStatsMs = 20;
        stallFetch((url) => url.endsWith("/stats"));
      },
    ],
  ])("should return analytics without ratings when Chess.com %s", async (_, failStats) => {
    const chesscom = mockChesscomPlayer({ hasStats: false });
    failStats(chesscom);

    const analytics = await fetchAnalytics(CHESSCOM_PLAYER, "blitz", "white");

    expectValidAnalytics(analytics);
    expect(analytics.performance).toEqual({
      lowestRating: null,
      lowestRatingDateTime: null,
      highestRating: null,
      highestRatingDateTime: null,
      currentRating: null,
      totalNumberOfGames: 5,
      totalNumberOfDisconnects: 1,
      currentLosingStreak: 5,
      currentWinningStreak: 0,
      tilt: false,
    });
    expect(analytics.latestPuzzleRating).toBeNull();
    expect(analytics.games.stats.numberOfGames).toEqual(5);
    expect(analytics.games.results).toEqual(["lose", "lose", "win", "lose", "lose"]);
    expect(analytics.games.openings).toHaveLength(5);
    expect(analytics.games.moveTimes).toHaveLength(5);
    expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/^Continuing without .*\/stats: ./));
  });
});
