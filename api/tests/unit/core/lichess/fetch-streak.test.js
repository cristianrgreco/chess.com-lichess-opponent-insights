import nock from "nock";
import { fetchStreak, LONGEST_SEARCH_DELAY_MS, MAX_GAMES } from "@/core/lichess/fetch-streak.js";
import { createLichessGame, toNdjson } from "../../../support/lichess.js";

const UNKNOWN = { currentWinningStreak: null, currentLosingStreak: null, tilt: false };
const RATING = 1500;
const NOW = Date.now();
const LONG_AGO = NOW - LONGEST_SEARCH_DELAY_MS - 60_000;
const JUST_NOW = NOW - 60_000;

const game = (options) => createLichessGame({ rating: RATING, lastMoveAt: LONG_AGO, ...options });
const casual = (options) => game({ rated: false, ...options });

function mockExport(...answers) {
  for (const games of answers) {
    nock("https://lichess.org").get("/api/games/user/DrNykterstein").query(true).reply(200, toNdjson(games));
  }
  return vi.spyOn(globalThis, "fetch");
}

const queriesOf = (fetch) => fetch.mock.calls.map(([url]) => Object.fromEntries(new URL(url).searchParams));

const streak = ({
  gameType = "blitz",
  lastPlayed = LONG_AGO,
  rating = RATING + 0.42,
  latestGames = [],
  colour = "white",
} = {}) =>
  fetchStreak("Bearer token", "DrNykterstein", gameType, {
    performance: {
      perf: { glicko: { rating } },
      stat: { playStreak: { lastDate: lastPlayed && new Date(lastPlayed).toISOString() } },
    },
    latestGames,
    colour,
  });

test("should count the newest games in both colours that ended the same", async () => {
  mockExport([
    game({ result: "lose" }),
    game({ result: "lose", colour: "black" }),
    game({ result: "lose" }),
    game({ result: "win", colour: "black" }),
    game({ result: "lose" }),
  ]);

  expect(await streak()).toEqual({ currentWinningStreak: 0, currentLosingStreak: 3, tilt: true });
});

test("should be 0 after a draw", async () => {
  mockExport([game({ result: "draw" }), game({ result: "win" })]);

  expect(await streak()).toEqual({ currentWinningStreak: 0, currentLosingStreak: 0, tilt: false });
});

test("should only ask for rated games of that type since the latest of this colour that ended differently", async () => {
  const fetch = mockExport([game({ result: "win" })]);

  await streak({
    colour: "black",
    latestGames: [
      game({ result: "win", colour: "black", createdAt: 400 }),
      game({ result: "lose", colour: "black", createdAt: 300, opening: null }),
      game({ result: "win", colour: "black", createdAt: 200 }),
      game({ result: "draw", colour: "black", createdAt: 100 }),
      game({ result: "lose", colour: "black", createdAt: 1 }),
    ],
  });

  expect(queriesOf(fetch)).toEqual([
    { max: String(MAX_GAMES), perfType: "blitz", rated: "true", since: "100", opening: "true" },
  ]);
});

test("should count every game that Lichess sends when none of them ended differently", async () => {
  const fetch = mockExport([game(), game({ colour: "black" }), game()]);

  expect(await streak({ latestGames: [game(), game()] })).toMatchObject({ currentWinningStreak: 3 });
  expect(queriesOf(fetch)[0]).not.toHaveProperty("since");
});

test("should leave out games that never started and games that neither side played under the player's name", async () => {
  mockExport([
    game({ result: "lose", opening: null }),
    game({ result: "lose", user: { name: "someone", id: "someone" } }),
    game({ result: "win" }),
    game({ result: "lose" }),
  ]);

  expect(await streak()).toMatchObject({ currentWinningStreak: 1, currentLosingStreak: 0 });
});

describe("when their last game is not the newest rated one that Lichess's search has", () => {
  const LOST_TWO = [game({ result: "lose", createdAt: 200 }), game({ result: "lose" }), game({ result: "win" })];
  const lostTwo = { currentWinningStreak: 0, currentLosingStreak: 2, tilt: false };

  test("should ask for nothing more when the search has caught up and their rating has not changed since", async () => {
    const fetch = mockExport(LOST_TWO);

    expect(await streak({ lastPlayed: LONG_AGO + 1 })).toEqual(lostTwo);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test("should add a rated game that has just ended, even if it left their rating as it was", async () => {
    const fetch = mockExport(LOST_TWO, [
      game({ result: "win", perf: "bullet" }),
      game({ result: "lose", colour: "black", lastMoveAt: JUST_NOW }),
      casual({ result: "win" }),
    ]);

    expect(await streak({ lastPlayed: JUST_NOW })).toEqual({
      currentWinningStreak: 0,
      currentLosingStreak: 3,
      tilt: true,
    });
    expect(queriesOf(fetch)[1]).toEqual({ max: String(MAX_GAMES), since: "201", opening: "true" });
  });

  test("should end the streak at a game that has just ended", async () => {
    mockExport(LOST_TWO, [game({ result: "win", lastMoveAt: JUST_NOW })]);

    expect(await streak({ lastPlayed: JUST_NOW })).toMatchObject({ currentWinningStreak: 1, currentLosingStreak: 0 });
  });

  test("should look for a missing game when their rating has changed, however long ago they played", async () => {
    mockExport(LOST_TWO, [game({ result: "win", rating: RATING + 8, lastMoveAt: LONG_AGO + 1 })]);

    expect(await streak({ lastPlayed: LONG_AGO + 1, rating: RATING + 8 })).toMatchObject({ currentWinningStreak: 1 });
  });

  test("should know the streak without reading every casual game since", async () => {
    mockExport(
      LOST_TWO,
      Array.from({ length: MAX_GAMES }, () => casual({ result: "win", lastMoveAt: JUST_NOW })),
    );

    expect(await streak({ lastPlayed: JUST_NOW })).toEqual(lostTwo);
  });

  test("should know the streak when Lichess gave their rating back but there is no game that is missing", async () => {
    mockExport(LOST_TWO, [casual({ lastMoveAt: JUST_NOW })]);

    expect(await streak({ lastPlayed: JUST_NOW, rating: RATING + 12 })).toEqual(lostTwo);
  });

  test.each([
    ["their last game is still missing", [game()]],
    [
      "there may be more rated games than Lichess was asked for",
      Array.from({ length: MAX_GAMES }, () => casual({ lastMoveAt: JUST_NOW })),
    ],
  ])("should not know the streak when their rating has changed and %s", async (_, newerGames) => {
    mockExport(LOST_TWO, newerGames);

    expect(await streak({ lastPlayed: JUST_NOW, rating: RATING + 8 })).toEqual(UNKNOWN);
  });
});

test("should work out their rating from the change that the newest game made", async () => {
  const fetch = mockExport([game({ result: "win", colour: "black", rating: RATING - 6, ratingDiff: 6 })]);

  expect(await streak({ lastPlayed: LONG_AGO + 1 })).toMatchObject({ currentWinningStreak: 1 });
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("should not know the streak when Lichess lists no games", async () => {
  mockExport([]);

  expect(await streak()).toEqual(UNKNOWN);
});

test.each([
  ["Lichess does not say when they last played", { lastPlayed: null }],
  ["they play several games at once", { gameType: "correspondence" }],
])("should not ask for the games when %s", async (_, options) => {
  const fetch = mockExport([game()]);

  expect(await streak(options)).toEqual(UNKNOWN);
  expect(fetch).not.toHaveBeenCalled();
});
