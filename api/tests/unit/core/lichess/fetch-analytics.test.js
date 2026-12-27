import { fetchAnalytics } from "@/core/lichess/fetch-analytics.js";
import { timeouts } from "@/core/upstream.js";
import { expectValidAnalytics } from "../../../support/expect-valid-analytics.js";
import { readFixture } from "../../../support/fixtures.js";
import { mockLichessPlayer } from "../../../support/lichess.js";
import { stallFetch } from "../../../support/stall-fetch.js";

const neverStartedGame = JSON.stringify({ id: "noStart1", status: "noStart", players: { white: {}, black: {} } });

test("should return analytics for the player's games", async () => {
  const { lichess } = mockLichessPlayer();

  const analytics = await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

  expectValidAnalytics(analytics);
  expect(analytics.performance).toMatchObject({
    currentRating: 1469.51,
    totalNumberOfGames: 9439,
    currentLosingStreak: 2,
    currentWinningStreak: 0,
  });
  expect(analytics.latestPuzzleRating).toEqual({ date: "2026-11-24T00:00:00.000Z", value: 1876 });
  expect(analytics.games.stats).toEqual({
    numberOfGames: 20,
    win: { mateRate: 0.3, resignRate: 0.4, outOfTimeRate: 0.2 },
    lose: { mateRate: 3 / 9, resignRate: 4 / 9, outOfTimeRate: 2 / 9 },
  });
  expect(analytics.games.openings).toHaveLength(12);
  expect(analytics.games.moveTimes).toHaveLength(20);
  expect(lichess.isDone()).toBe(true);
});

test("should return analytics without ratings when Lichess hides them, as it does for players who broke its rules", async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  const { lichess } = mockLichessPlayer({
    performanceStatus: 404,
    performance: { error: "Not found" },
    ratingHistory: [],
  });

  const analytics = await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

  expect(analytics.performance).toEqual({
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
  expect(analytics.latestPuzzleRating).toBeNull();
  expect(analytics.games.stats.numberOfGames).toEqual(20);
  expect(analytics.games.results).toHaveLength(20);
  expect(analytics.games.openings).toHaveLength(12);
  expect(analytics.games.moveTimes).toHaveLength(20);
  expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/^Continuing without .*\/perf\/blitz: ./));
  expect(lichess.isDone()).toBe(true);
});

test.each([401, 429, 503])("should fail when Lichess answers a %i for the ratings", async (performanceStatus) => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  mockLichessPlayer({ performanceStatus, performance: {} });

  await expect(fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white")).rejects.toMatchObject({
    status: performanceStatus,
  });
});

test.each([
  ["limits the rate of requests", { ratingHistoryStatus: 429 }],
  ["is down", { ratingHistoryStatus: 500 }],
  ["stops accepting the token half way", { ratingHistoryStatus: 401 }],
  ["answers with something unexpected", { ratingHistory: "<html>Just a moment...</html>" }],
])("should return analytics without a puzzle rating when Lichess %s", async (_, options) => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  const { lichess } = mockLichessPlayer(options);

  const analytics = await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

  expect(analytics.latestPuzzleRating).toBeNull();
  expect(analytics.performance).toMatchObject({ currentRating: 1469.51, totalNumberOfGames: 9439 });
  expect(analytics.games.stats.numberOfGames).toEqual(20);
  expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/^Continuing without .*\/rating-history: ./));
  expect(lichess.isDone()).toBe(true);
});

test("should fail when Lichess rejects the token, before asking for anything else", async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  const { requests } = mockLichessPlayer({ gamesStatus: 401, games: "" });

  await expect(fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white")).rejects.toMatchObject({
    status: 401,
  });
  expect(requests.paths).toEqual(["games"]);
});

test("should make one request at a time", async () => {
  const { requests } = mockLichessPlayer({ delay: 20 });

  await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

  expect(requests.maxInFlight).toEqual(1);
  expect(requests.paths).toEqual(["games", "perf", "rating-history", "analysed-games"]);
});

describe("accuracy", () => {
  const accuracyInTheGames = { average: 65.5, numberOfGames: 2 };
  const player = { user: { name: "DrNykterstein", id: "drnykterstein" } };
  const analysed = (accuracy) => ({ analysis: { accuracy } });
  const toNdjson = (games) => games.map((game) => JSON.stringify(game)).join("\n");
  const game = (id, players) => ({ id, status: "mate", winner: "white", opening: { name: "Ruy Lopez" }, players });
  const games = toNdjson([
    game("first", { white: { ...player, ...analysed(61) }, black: analysed(99) }),
    game("second", { white: { ...player, ...analysed(70) }, black: analysed(99) }),
    game("third", { white: player, black: {} }),
  ]);

  test("should be the player's own, over their games and their latest analysed games in both colours", async () => {
    const analysedGames = toNdjson([
      game("second", { white: { ...player, ...analysed(70) }, black: analysed(99) }),
      game("fourth", { white: analysed(99), black: { ...player, ...analysed(85) } }),
    ]);
    mockLichessPlayer({ games, analysedGames });

    const analytics = await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

    expectValidAnalytics(analytics);
    expect(analytics.games.accuracy).toEqual({ average: 72, numberOfGames: 3 });
    expect(analytics.games.stats.numberOfGames).toEqual(3);
  });

  test.each([
    ["limits the rate of requests", { analysedGamesStatus: 429 }],
    ["is down", { analysedGamesStatus: 503 }],
    ["answers with something unexpected", { analysedGames: "<html>Just a moment...</html>" }],
  ])("should come from the player's games alone when Lichess %s", async (_, options) => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    mockLichessPlayer({ games, ...options });

    const analytics = await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

    expect(analytics.games.accuracy).toEqual(accuracyInTheGames);
    expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/^Continuing without .*'s analysed games: ./));
  });

  test("should not keep the player waiting when Lichess takes too long", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    timeouts.lichessAnalysedGamesMs = 20;
    mockLichessPlayer({ games });
    stallFetch((url) => url.includes("analysed=true"));

    const analytics = await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

    expect(analytics.games.accuracy).toEqual(accuracyInTheGames);
  });
});

test("should exclude games that never started", async () => {
  mockLichessPlayer({ games: `${neverStartedGame}\n${readFixture("lichess/games.ndjson")}` });

  const analytics = await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

  expect(analytics.games.stats.numberOfGames).toEqual(20);
  expect(analytics.games.moveTimes).toHaveLength(20);
});

test("should return analytics from a real export of a player's games", async () => {
  mockLichessPlayer({ games: readFixture("lichess/user-games.ndjson") });

  const analytics = await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

  expectValidAnalytics(analytics);
  const { games } = analytics;
  expect(games.stats).toEqual({
    numberOfGames: 10,
    win: { mateRate: 0.2, resignRate: 0.4, outOfTimeRate: 0.4 },
    lose: { mateRate: 0.4, resignRate: 0.6, outOfTimeRate: 0 },
  });
  expect(games.openings.slice(0, 2)).toEqual([
    {
      name: "French Defense",
      insights: expect.objectContaining({ numberOfGames: 3, totals: { win: 2, lose: 1, draw: 0 } }),
      variations: [{ name: "Exchange Variation", insights: expect.objectContaining({ numberOfGames: 3 }) }],
    },
    {
      name: "Sicilian Defense",
      insights: expect.objectContaining({ numberOfGames: 2, totals: { win: 2, lose: 0, draw: 0 } }),
      variations: [
        { name: "Hyperaccelerated Pterodactyl", insights: expect.objectContaining({ numberOfGames: 1 }) },
        { name: "Old Sicilian", insights: expect.objectContaining({ numberOfGames: 1 }) },
      ],
    },
  ]);
  expect(games.moveTimes).toHaveLength(10);
});
