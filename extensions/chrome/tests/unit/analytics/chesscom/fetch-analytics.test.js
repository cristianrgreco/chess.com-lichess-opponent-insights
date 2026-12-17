import nock from "nock";
import { fetchAnalytics } from "@/analytics/chesscom/fetch-analytics.js";
import { readJsonFixture } from "../../../support/fixtures.js";

let chesscom;

beforeEach(() => {
  chesscom = nock("https://api.chess.com/pub/player/leanbeansteenmachine");
  chesscom.get("/games/archives").reply(200, readJsonFixture("chesscom/archives.json"));
});

function mockStats() {
  chesscom.get("/stats").reply(200, readJsonFixture("chesscom/stats.json"));
}

function mockArchives(months = ["2026/01", "2024/09", "2023/08"]) {
  for (const month of months) {
    chesscom.get(`/games/${month}`).reply(200, readJsonFixture(`chesscom/games-${month.replace("/", "-")}.json`));
  }
}

afterEach(() => {
  expect(chesscom.isDone()).toBe(true);
});

test("should return analytics for the player's games as white", async () => {
  mockStats();
  mockArchives();

  const analytics = await fetchAnalytics("leanbeansteenmachine", "blitz", "white");

  expect(analytics.performance).toEqual({
    lowestRating: 1003,
    lowestRatingDateTime: null,
    highestRating: 1346,
    highestRatingDateTime: "2024-09-12T20:06:53.000Z",
    currentRating: 1128,
    totalNumberOfGames: 5,
    totalNumberOfDisconnects: 1,
    currentLosingStreak: 2,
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
});

test("should return analytics for the player's games as black", async () => {
  mockStats();
  mockArchives();

  const analytics = await fetchAnalytics("leanbeansteenmachine", "blitz", "black");

  expect(analytics.games.stats).toEqual({
    numberOfGames: 6,
    win: { mateRate: 0, resignRate: 0.5, outOfTimeRate: 0.5 },
    lose: { mateRate: 0.25, resignRate: 0.75, outOfTimeRate: 0 },
  });
  expect(analytics.performance).toEqual(
    expect.objectContaining({ totalNumberOfGames: 6, totalNumberOfDisconnects: 0, currentLosingStreak: 3, tilt: true }),
  );
});

test("should return analytics for the other games, without a streak, when the newest archive is missing", async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  mockStats();
  chesscom.get("/games/2026/01").reply(404, { code: 0, message: "An internal error has occurred." });
  mockArchives(["2024/09", "2023/08"]);

  const analytics = await fetchAnalytics("leanbeansteenmachine", "blitz", "white");

  expect(analytics.games.stats.numberOfGames).toEqual(4);
  expect(analytics.performance).toMatchObject({
    currentRating: 1128,
    totalNumberOfGames: 4,
    currentLosingStreak: null,
    currentWinningStreak: null,
  });
});

test("should return analytics without ratings when Chess.com has no stats for the player", async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  chesscom.get("/stats").reply(404, { code: 0, message: "An internal error has occurred." });
  mockArchives();

  const analytics = await fetchAnalytics("leanbeansteenmachine", "blitz", "white");

  expect(analytics.games.stats.numberOfGames).toEqual(5);
  expect(analytics.performance).toMatchObject({
    lowestRating: null,
    highestRating: null,
    highestRatingDateTime: null,
    currentRating: null,
    totalNumberOfGames: 5,
    currentLosingStreak: 2,
  });
  expect(analytics.latestPuzzleRating).toBeNull();
});
