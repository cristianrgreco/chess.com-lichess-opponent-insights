import nock from "nock";
import { fetchStreak, MAX_NEWER_GAMES, MAX_STREAK } from "@/core/lichess/fetch-streak.js";
import { createLichessGame, toNdjson } from "../../../support/lichess.js";

const UNKNOWN = { currentWinningStreak: null, currentLosingStreak: null, tilt: false };
const RATING = 1500;
const JUST_NOW = Date.now();
const LONG_AGO = JUST_NOW - 60 * 60 * 1000;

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
    { max: String(MAX_STREAK), perfType: "blitz", rated: "true", since: "100", opening: "true" },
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
    expect(queriesOf(fetch)[1]).toEqual({ max: String(MAX_NEWER_GAMES), since: "201", opening: "true" });
  });

  test("should end the streak at a game that has just ended", async () => {
    mockExport(LOST_TWO, [game({ result: "win", lastMoveAt: JUST_NOW })]);

    expect(await streak({ lastPlayed: JUST_NOW })).toMatchObject({ currentWinningStreak: 1, currentLosingStreak: 0 });
  });

  test("should go by the rating that the newest of all those games left them with", async () => {
    mockExport(LOST_TWO, [
      ...Array.from({ length: MAX_NEWER_GAMES - 1 }, () => game({ result: "win", perf: "bullet" })),
      game({ result: "lose", rating: RATING - 8, lastMoveAt: JUST_NOW }),
    ]);

    expect(await streak({ lastPlayed: JUST_NOW, rating: RATING - 8 })).toMatchObject({ currentLosingStreak: 3 });
  });

  test("should know the streak without reading every casual game since", async () => {
    mockExport(
      LOST_TWO,
      Array.from({ length: MAX_NEWER_GAMES }, () => casual({ result: "win", lastMoveAt: JUST_NOW })),
    );

    expect(await streak({ lastPlayed: JUST_NOW })).toEqual(lostTwo);
  });

  test("should know the streak when Lichess gave their rating back but there is no game that is missing", async () => {
    mockExport(LOST_TWO, [casual({ lastMoveAt: JUST_NOW })]);

    expect(await streak({ lastPlayed: JUST_NOW, rating: RATING + 12 })).toEqual(lostTwo);
  });

  test("should not know the streak when their last game is still missing, even if their rating is the same", async () => {
    mockExport(LOST_TWO, []);

    expect(await streak({ lastPlayed: JUST_NOW })).toEqual(UNKNOWN);
  });

  test("should not know the streak when a rated game may be missing among more games than were asked for", async () => {
    mockExport(
      LOST_TWO,
      Array.from({ length: MAX_NEWER_GAMES }, () => casual({ lastMoveAt: JUST_NOW })),
    );

    expect(await streak({ lastPlayed: JUST_NOW, rating: RATING + 8 })).toEqual(UNKNOWN);
  });
});

test("should work out the rating that a game left them with from the change that it made", async () => {
  mockExport(
    [game({ result: "win", colour: "black", rating: RATING - 6, ratingDiff: 6 })],
    Array.from({ length: MAX_NEWER_GAMES }, () => casual({ lastMoveAt: JUST_NOW })),
  );

  expect(await streak({ lastPlayed: JUST_NOW })).toMatchObject({ currentWinningStreak: 1 });
});

test("should stop reading once the streak has ended", async () => {
  const cancel = vi.fn();
  const body = new ReadableStream({
    start: (controller) =>
      controller.enqueue(new TextEncoder().encode(toNdjson([game({ result: "win" }), game({ result: "lose" })]))),
    cancel,
  });
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(body));

  expect(await streak()).toMatchObject({ currentWinningStreak: 1 });
  expect(cancel).toHaveBeenCalled();
});

test("should count a game once when both exports have it, as for a bot that plays several at once", async () => {
  const overlapping = game({ result: "lose" });
  mockExport(
    [game({ result: "lose" }), overlapping, game({ result: "win" })],
    [game({ result: "lose", lastMoveAt: JUST_NOW }), overlapping],
  );

  expect(await streak({ lastPlayed: JUST_NOW })).toMatchObject({ currentLosingStreak: 3 });
});

test("should stop counting at the longest streak that it asks for", async () => {
  mockExport(
    Array.from({ length: MAX_STREAK }, () => game({ result: "win" })),
    [game({ result: "win", lastMoveAt: JUST_NOW })],
  );

  expect(await streak({ lastPlayed: JUST_NOW })).toMatchObject({ currentWinningStreak: MAX_STREAK });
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
