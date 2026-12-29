import { fetchAnalytics } from "@/core/lichess/fetch-analytics.js";
import { timeouts } from "@/core/upstream.js";
import { expectValidAnalytics } from "../../../support/expect-valid-analytics.js";
import { readFixture } from "../../../support/fixtures.js";
import { createLichessGame, LAST_PLAYED, mockLichessPlayer, toNdjson } from "../../../support/lichess.js";
import { stallFetch } from "../../../support/stall-fetch.js";

const neverStartedGame = JSON.stringify({
  id: "noStart1",
  status: "noStart",
  moves: "",
  players: { white: {}, black: {} },
});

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
  const { requests } = mockLichessPlayer({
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
  expect(requests.paths).toEqual(["games", "perf", "rating-history", "analysed-games"]);
});

test.each([
  ["is down", { performanceStatus: 503 }],
  ["limits the rate of requests", { performanceStatus: 429 }],
  ["answers with something unexpected", { performance: "<html>Just a moment...</html>" }],
])("should return the games without ratings when Lichess %s", async (_, options) => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  mockLichessPlayer(options);

  const analytics = await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

  expectValidAnalytics(analytics);
  expect(analytics.performance).toMatchObject({ currentRating: null, highestRating: null, totalNumberOfGames: 0 });
  expect(analytics.performance).toMatchObject({ currentLosingStreak: null, currentWinningStreak: null });
  expect(analytics.games.stats.numberOfGames).toEqual(20);
  expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/^Continuing without .*\/perf\/blitz: ./));
});

test.each([
  ["perf", { performanceStatus: 429 }, ["games", "perf"]],
  ["rating-history", { ratingHistoryStatus: 429 }, ["games", "perf", "rating-history"]],
  ["streak", { streakGamesStatus: 429 }, ["games", "perf", "rating-history", "streak"]],
])("should ask for nothing more once Lichess limits the rate of requests at %s", async (_, options, paths) => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  const { requests } = mockLichessPlayer(options);

  await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

  expect(requests.paths).toEqual(paths);
});

test("should not keep the player waiting for ratings that take too long, nor ask for anything else then", async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  timeouts.lichessStatsMs = 20;
  const { requests } = mockLichessPlayer();
  stallFetch((url) => url.includes("/perf/"));

  const analytics = await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

  expect(analytics.performance.currentRating).toBeNull();
  expect(analytics.games.stats.numberOfGames).toEqual(20);
  expect(requests.paths).toEqual(["games"]);
});

test.each(["performanceStatus", "streakGamesStatus", "ratingHistoryStatus", "analysedGamesStatus"])(
  "should fail when Lichess stops accepting the token half way (%s)",
  async (request) => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    mockLichessPlayer({ [request]: 401 });

    await expect(fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white")).rejects.toMatchObject({
      status: 401,
    });
  },
);

test.each([
  ["10 minutes", 10, true],
  ["a day", 24 * 60, false],
])("should only call three losses in a row tilt when the last one was recent: %s ago", async (_, minutes, tilt) => {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse(LAST_PLAYED) + minutes * 60_000);
  const results = ["lose", "lose", "lose", "win"];
  mockLichessPlayer({ streakGames: toNdjson(results.map((result) => createLichessGame({ result }))) });

  const { performance } = await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

  expect(performance).toMatchObject({ currentLosingStreak: 3, tilt });
});

test("should count a break from when a game ended, not from when it began", async () => {
  const now = Date.parse(LAST_PLAYED);
  vi.spyOn(Date, "now").mockReturnValue(now);
  const lost = createLichessGame({ result: "lose", createdAt: now - 70 * 60_000, lastMoveAt: now });
  mockLichessPlayer({ streakGames: toNdjson([lost, lost, lost, createLichessGame()]) });

  const { performance } = await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

  expect(performance).toMatchObject({ currentLosingStreak: 3, tilt: true });
});

test("should not call yesterday's losses tilt because of a casual game since", async () => {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse(LAST_PLAYED) + 60_000);
  const lastMoveAt = Date.parse(LAST_PLAYED) - 24 * 60 * 60_000;
  const lost = createLichessGame({ result: "lose", createdAt: lastMoveAt - 60_000, lastMoveAt });
  mockLichessPlayer({
    streakGames: toNdjson([createLichessGame({ rated: false }), lost, lost, lost, createLichessGame()]),
  });

  const { performance } = await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

  expect(performance).toMatchObject({ currentLosingStreak: 3, tilt: false });
});

test("should not count games against the computer in the streak, nor any others that were not rated", async () => {
  const computer = { aiLevel: 8 };
  mockLichessPlayer({
    streakGames: toNdjson([
      createLichessGame({ result: "lose", rated: false, rival: computer }),
      createLichessGame({ result: "lose", rated: false, colour: "black", rival: computer }),
      createLichessGame({ result: "lose", rated: false }),
      createLichessGame({ result: "win" }),
      createLichessGame({ result: "win", colour: "black" }),
      createLichessGame({ result: "lose" }),
    ]),
  });

  const { performance } = await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

  expect(performance).toMatchObject({ currentWinningStreak: 2, currentLosingStreak: 0, tilt: false });
});

test.each([
  ["is down", { streakGamesStatus: 503 }],
  ["stops half way", { streakGames: `${toNdjson([createLichessGame({ result: "lose" })])}{"id":"thi` }],
])("should return the games and ratings without a streak when Lichess %s", async (_, options) => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  const { lichess } = mockLichessPlayer(options);

  const analytics = await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

  expectValidAnalytics(analytics);
  expect(analytics.performance).toMatchObject({
    currentRating: 1469.51,
    currentLosingStreak: null,
    currentWinningStreak: null,
  });
  expect(analytics.games.stats.numberOfGames).toEqual(20);
  expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/^Continuing without .*'s streak: ./));
  expect(lichess.isDone()).toBe(true);
});

test.each([
  ["is down", { ratingHistoryStatus: 500 }],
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
  expect(requests.paths).toEqual(["games", "perf", "rating-history", "streak", "analysed-games"]);
});

describe("accuracy", () => {
  const accuracyInTheGames = { average: 65.5, numberOfGames: 2 };
  const player = { user: { name: "DrNykterstein", id: "drnykterstein" } };
  const analysed = (accuracy) => ({ analysis: { accuracy } });
  const game = (id, players) => ({ ...createLichessGame({ result: "win" }), id, players });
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

  const analysedAs = (colour, accuracies) =>
    accuracies.map((accuracy, i) =>
      game(`${colour}-${i}`, { white: {}, black: {}, [colour]: { ...player, ...analysed(accuracy) } }),
    );

  test.each([
    [0, { max: "15", color: undefined }],
    [4, { max: "11", color: undefined }],
    [5, { max: "10", color: "black" }],
    [10, { max: "5", color: "black" }],
    [64, { max: "5", color: "black" }],
  ])("should ask for more when %i of their games are analysed: %j", async (numberAnalysed, query) => {
    const { requests } = mockLichessPlayer({
      games: toNdjson([
        ...analysedAs("white", Array(numberAnalysed).fill(80)),
        game("not-analysed", { white: player, black: {} }),
      ]),
    });

    await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

    expect(requests.analysedGamesQuery).toMatchObject({ max: query.max });
    expect(requests.analysedGamesQuery.color).toEqual(query.color);
  });

  test.each([
    ["five of the other colour", 5, { average: 70, numberOfGames: 15 }],
    ["the only one of the other colour", 1, { average: 78, numberOfGames: 15 }],
    ["none of the other colour", 0, { average: 80, numberOfGames: 15 }],
  ])("should be over the latest 15, with %s, when most of their games are analysed", async (_, others, accuracy) => {
    mockLichessPlayer({
      games: toNdjson(analysedAs("white", [...Array(15).fill(80), ...Array(24).fill(0)])),
      analysedGames: toNdjson(analysedAs("black", Array(others).fill(50))),
    });

    const analytics = await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

    expect(analytics.games.accuracy).toEqual(accuracy);
    expect(analytics.games.stats.numberOfGames).toEqual(39);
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

test("should exclude games that never started, or that the opponent never turned up for", async () => {
  const noShows = toNdjson(
    ["noStart", "outoftime"].map((status) => ({ ...createLichessGame({ result: "win", moves: "e4" }), status })),
  );
  mockLichessPlayer({ games: `${neverStartedGame}\n${noShows}${readFixture("lichess/games.ndjson")}` });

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
