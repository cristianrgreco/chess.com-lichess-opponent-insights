import nock from "nock";
import { fetchStreak, MAX_GAMES } from "@/core/lichess/fetch-streak.js";
import { createLichessGame, LAST_PLAYED, toNdjson } from "../../../support/lichess.js";

const UNKNOWN = { currentWinningStreak: null, currentLosingStreak: null, tilt: false };

const lastMoveAt = Date.parse(LAST_PLAYED) - 1;

function mockExport(...answers) {
  for (const games of answers) {
    nock("https://lichess.org").get("/api/games/user/DrNykterstein").query(true).reply(200, toNdjson(games));
  }
  return vi.spyOn(globalThis, "fetch");
}

function mockExportThatStaysOpen(games) {
  const cancel = vi.fn();
  const start = (controller) => controller.enqueue(new TextEncoder().encode(toNdjson(games)));
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(new ReadableStream({ start, cancel })));
  return cancel;
}

const games = (length, options) => Array.from({ length }, () => createLichessGame(options));

const queriesOf = (fetch) => fetch.mock.calls.map(([url]) => Object.fromEntries(new URL(url).searchParams));

const streak = ({ gameType = "blitz", lastPlayed = LAST_PLAYED, latestGames = [], colour = "white" } = {}) =>
  fetchStreak("Bearer token", "DrNykterstein", gameType, { lastPlayed, latestGames, colour });

test("should count the newest rated games in both colours that ended the same", async () => {
  mockExport([
    createLichessGame({ result: "lose" }),
    createLichessGame({ result: "lose", colour: "black" }),
    createLichessGame({ result: "lose" }),
    createLichessGame({ result: "win", colour: "black" }),
    createLichessGame({ result: "lose" }),
  ]);

  expect(await streak()).toEqual({ currentWinningStreak: 0, currentLosingStreak: 3, tilt: false });
});

test("should be 0 after a draw", async () => {
  mockExport([createLichessGame({ result: "draw" }), createLichessGame({ result: "win" })]);

  expect(await streak()).toEqual({ currentWinningStreak: 0, currentLosingStreak: 0, tilt: false });
});

test("should ask for every game of that type since the latest of this colour that ended differently", async () => {
  const fetch = mockExport([createLichessGame({ result: "win" })]);

  await streak({
    colour: "black",
    latestGames: [
      createLichessGame({ result: "win", colour: "black", createdAt: 400 }),
      createLichessGame({ result: "lose", colour: "black", createdAt: 300, opening: null }),
      createLichessGame({ result: "win", colour: "black", createdAt: 200 }),
      createLichessGame({ result: "draw", colour: "black", createdAt: 100 }),
      createLichessGame({ result: "lose", colour: "black", createdAt: 1 }),
    ],
  });

  expect(queriesOf(fetch)).toEqual([{ perfType: "blitz", since: "100", opening: "true" }]);
});

test("should count every game that Lichess sends when none of them ended differently", async () => {
  const fetch = mockExport([createLichessGame(), createLichessGame({ colour: "black" }), createLichessGame()]);

  expect(await streak({ latestGames: [createLichessGame(), createLichessGame()] })).toMatchObject({
    currentWinningStreak: 3,
  });
  expect(queriesOf(fetch)[0]).not.toHaveProperty("since");
});

test("should leave out games that never started and games that neither side played under the player's name", async () => {
  mockExport([
    createLichessGame({ result: "lose", opening: null }),
    createLichessGame({ result: "lose", user: { name: "someone", id: "someone" } }),
    createLichessGame({ result: "win" }),
    createLichessGame({ result: "lose" }),
  ]);

  expect(await streak()).toMatchObject({ currentWinningStreak: 1, currentLosingStreak: 0 });
});

test("should stop reading once the streak has ended", async () => {
  const cancel = mockExportThatStaysOpen([createLichessGame({ result: "win" }), createLichessGame({ result: "lose" })]);

  expect(await streak()).toMatchObject({ currentWinningStreak: 1 });
  expect(cancel).toHaveBeenCalled();
});

test("should stop reading at the most games that it needs, though Lichess sends more", async () => {
  const cancel = mockExportThatStaysOpen(games(MAX_GAMES + 5));

  await streak();

  expect(cancel).toHaveBeenCalled();
});

test.each([
  ["they are all casual", games(MAX_GAMES, { rated: false })],
  ["the rated ones all ended the same", [...games(MAX_GAMES - 1, { rated: false }), createLichessGame()]],
])("should not know the streak when it may be longer than the most games that it reads: %s", async (_, played) => {
  mockExport(played);

  expect(await streak()).toEqual(UNKNOWN);
});

test("should not know the streak when newer games add to one that may be longer", async () => {
  mockExport(games(MAX_GAMES, { lastMoveAt }), [createLichessGame()]);

  expect(await streak()).toEqual(UNKNOWN);
});

test("should know a streak that ends at the last game that it reads", async () => {
  mockExport([
    createLichessGame({ result: "lose" }),
    ...games(MAX_GAMES - 2, { rated: false }),
    createLichessGame({ result: "win" }),
  ]);

  expect(await streak()).toMatchObject({ currentLosingStreak: 1 });
});

test("should be 0 for a player with a few casual games and no rated ones", async () => {
  mockExport(games(MAX_GAMES - 1, { rated: false }));

  expect(await streak()).toEqual({ currentWinningStreak: 0, currentLosingStreak: 0, tilt: false });
});

describe("when Lichess's search does not have their last game yet", () => {
  test("should add the games that it is missing, leaving out those of other types", async () => {
    const fetch = mockExport(
      [
        createLichessGame({ result: "lose", createdAt: 200, lastMoveAt }),
        createLichessGame({ result: "lose", colour: "black" }),
        createLichessGame({ result: "win" }),
      ],
      [
        createLichessGame({ result: "win", perf: "bullet" }),
        createLichessGame({ result: "lose", colour: "black" }),
        createLichessGame({ result: "win", perf: "bullet" }),
      ],
    );

    expect(await streak()).toEqual({ currentWinningStreak: 0, currentLosingStreak: 3, tilt: false });
    expect(queriesOf(fetch)).toEqual([
      { perfType: "blitz", opening: "true" },
      { max: String(MAX_GAMES), since: "201", opening: "true" },
    ]);
  });

  test("should end the streak at one of the missing games", async () => {
    mockExport(
      [createLichessGame({ result: "lose", lastMoveAt }), createLichessGame({ result: "lose", lastMoveAt })],
      [createLichessGame({ result: "win" })],
    );

    expect(await streak()).toEqual({ currentWinningStreak: 1, currentLosingStreak: 0, tilt: false });
  });

  test.each([
    ["it is still missing", [createLichessGame({ lastMoveAt })]],
    [
      "there may be more missing games than Lichess was asked for, whatever their type",
      [createLichessGame(), ...games(MAX_GAMES - 1, { perf: "bullet" })],
    ],
  ])("should not know the streak when %s", async (_, newerGames) => {
    mockExport([createLichessGame({ lastMoveAt })], newerGames);

    expect(await streak()).toEqual(UNKNOWN);
  });
});

test("should not know the streak when Lichess lists no games", async () => {
  mockExport([]);

  expect(await streak()).toEqual(UNKNOWN);
});

test.each([
  ["Lichess does not say when they last played", { lastPlayed: null }],
  ["they play several games at once", { gameType: "correspondence" }],
])("should not ask for the games when %s", async (_, options) => {
  const fetch = mockExport([createLichessGame()]);

  expect(await streak(options)).toEqual(UNKNOWN);
  expect(fetch).not.toHaveBeenCalled();
});
