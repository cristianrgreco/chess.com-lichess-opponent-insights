import nock from "nock";
import { ENOUGH_GAMES } from "@/core/analytics.js";
import { fetchAnalysedGames, fetchGames } from "@/core/lichess/fetch-games.js";
import { timeouts } from "@/core/upstream.js";
import { readFixture } from "../../../support/fixtures.js";

const GAMES_PARAMS = {
  max: "64",
  rated: "true",
  perfType: "blitz",
  color: "white",
  clocks: "true",
  accuracy: "true",
  opening: "true",
  pgnInJson: "true",
};

test("should return the player's games, forwarding the authorisation", async () => {
  const lichess = nock("https://lichess.org", {
    reqheaders: { authorization: "Bearer token", accept: "application/x-ndjson" },
  })
    .get("/api/games/user/DrNykterstein")
    .query(GAMES_PARAMS)
    .reply(200, readFixture("lichess/games.ndjson"));

  const games = await fetchGames("Bearer token", "DrNykterstein", "blitz", "white");

  expect(games).toHaveLength(20);
  expect(games[0].id).toEqual("Tc4YijFb");
  expect(lichess.isDone()).toBe(true);
});

test("should not send an authorisation header when there is none", async () => {
  const lichess = nock("https://lichess.org", { badheaders: ["authorization"] })
    .get("/api/games/user/DrNykterstein")
    .query(true)
    .reply(200, "");

  expect(await fetchGames(undefined, "DrNykterstein", "blitz", "white")).toEqual([]);
  expect(lichess.isDone()).toBe(true);
});

test("should return 64 games when Lichess sends more, as it does by rounding up to batches of 30", async () => {
  const games = Array.from({ length: 90 }, (_, i) => JSON.stringify({ id: i }));
  nock("https://lichess.org").get("/api/games/user/DrNykterstein").query(true).reply(200, games.join("\n"));

  const fetched = await fetchGames("Bearer token", "DrNykterstein", "blitz", "white");

  expect(fetched.map(({ id }) => id)).toEqual(Array.from({ length: 64 }, (_, i) => i));
});

describe("when Lichess sends the games slowly", () => {
  const numbered = (length, from = 0) =>
    Array.from({ length }, (_, i) => `${JSON.stringify({ id: from + i })}\n`).join("");

  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  function mockSlowExport(...parts) {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_, { signal }) => {
      const start = async (controller) => {
        signal.addEventListener("abort", () => controller.error(signal.reason));
        for (const { afterMs, games, isLost } of parts) {
          await new Promise((resolve) => setTimeout(resolve, afterMs));
          if (isLost) controller.error(new TypeError("terminated"));
          else controller.enqueue(new TextEncoder().encode(games));
        }
      };
      return new Response(new ReadableStream({ start: (controller) => void start(controller) }));
    });
  }

  test("should settle for fewer games, without waiting for the rest", async () => {
    Object.assign(timeouts, { lichessSettleMs: 50, lichessGameExportMs: 60_000 });
    mockSlowExport({ afterMs: 0, games: numbered(ENOUGH_GAMES - 1) }, { afterMs: 100, games: numbered(1, 39) });

    const games = await fetchGames("Bearer token", "DrNykterstein", "blitz", "white");

    expect(games.map(({ id }) => id)).toEqual(Array.from({ length: ENOUGH_GAMES }, (_, i) => i));
    expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/^Settled for 40 games after \d+ ms$/));
  });

  test("should return what it has, without waiting for another game, when that is enough", async () => {
    Object.assign(timeouts, { lichessSettleMs: 50, lichessGameExportMs: 60_000 });
    mockSlowExport({ afterMs: 0, games: numbered(50) });

    expect(await fetchGames("Bearer token", "DrNykterstein", "blitz", "white")).toHaveLength(50);
    expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/^Settled for 50 games after \d+ ms$/));
  });

  test("should count the wait for the first game", async () => {
    Object.assign(timeouts, { lichessSettleMs: 50, lichessGameExportMs: 60_000 });
    mockSlowExport({ afterMs: 100, games: numbered(90) });

    expect(await fetchGames("Bearer token", "DrNykterstein", "blitz", "white")).toHaveLength(ENOUGH_GAMES);
  });

  test.each([
    [ENOUGH_GAMES, "resolves"],
    [ENOUGH_GAMES - 1, "rejects"],
  ])("should need enough games when the connection is lost: with %i, it %s", async (count, outcome) => {
    mockSlowExport({ afterMs: 0, games: numbered(count) }, { afterMs: 20, isLost: true });

    const fetching = fetchGames("Bearer token", "DrNykterstein", "blitz", "white");

    if (outcome === "resolves") {
      await expect(fetching).resolves.toHaveLength(count);
    } else {
      await expect(fetching).rejects.toThrow("terminated");
      expect(console.log).not.toHaveBeenCalledWith(expect.stringContaining("Gave up"));
    }
  });

  test("should not settle for a few of the player's games", async () => {
    Object.assign(timeouts, { lichessSettleMs: 0, lichessGameExportMs: 200 });
    mockSlowExport({ afterMs: 0, games: numbered(ENOUGH_GAMES - 1) });

    await expect(fetchGames("Bearer token", "DrNykterstein", "blitz", "white")).rejects.toMatchObject({
      name: "TimeoutError",
    });
    expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/^Gave up with 39 games after \d+ ms$/));
  });
});

test("should not say how many games came when Lichess itself gave up", async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  nock("https://lichess.org").get("/api/games/user/DrNykterstein").query(true).reply(504, "");

  await expect(fetchGames("Bearer token", "DrNykterstein", "blitz", "white")).rejects.toMatchObject({ status: 504 });
  expect(console.log).not.toHaveBeenCalledWith(expect.stringContaining("Gave up"));
});

test("should wait longer than for other requests, as Lichess can take ~10s to export some players' games", async () => {
  Object.assign(timeouts, { requestMs: 20, lichessGameExportMs: 2_000 });
  nock("https://lichess.org")
    .get("/api/games/user/DrNykterstein")
    .query(true)
    .delay(100)
    .reply(200, readFixture("lichess/games.ndjson"));

  const games = await fetchGames("Bearer token", "DrNykterstein", "blitz", "white");

  expect(games).toHaveLength(20);
});

test("should give up on an export that takes too long", async () => {
  timeouts.lichessGameExportMs = 20;
  vi.spyOn(console, "log").mockImplementation(() => {});
  nock("https://lichess.org").get("/api/games/user/DrNykterstein").query(true).delay(1_000).reply(200, "");

  await expect(fetchGames("Bearer token", "DrNykterstein", "blitz", "white")).rejects.toMatchObject({
    platform: "lichess",
    status: 504,
  });
});

test("should ask for the latest analysed games of a colour, without their moves", async () => {
  vi.spyOn(Date, "now").mockReturnValue(Date.UTC(2026, 11, 27));
  const lichess = nock("https://lichess.org", { reqheaders: { authorization: "Bearer token" } })
    .get("/api/games/user/DrNykterstein")
    .query({
      max: "9",
      color: "black",
      since: String(Date.UTC(2026, 5, 28)),
      rated: "true",
      perfType: "blitz",
      analysed: "true",
      accuracy: "true",
      moves: "false",
    })
    .reply(200, readFixture("lichess/games.ndjson"));

  const games = await fetchAnalysedGames("Bearer token", "DrNykterstein", "blitz", { max: 9, color: "black" });

  expect(games).toHaveLength(20);
  expect(lichess.isDone()).toBe(true);
});

describe("when an export stops half way", () => {
  const TWO_GAMES_AND_A_HALF = '{"id":"first"}\n{"id":"second"}\n{"id":"thi';

  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  function mockExport({ failsAfterMs } = {}) {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_, { signal }) => {
      const start = (controller) => {
        controller.enqueue(new TextEncoder().encode(TWO_GAMES_AND_A_HALF));
        signal.addEventListener("abort", () => controller.error(signal.reason));
        if (failsAfterMs) {
          setTimeout(() => controller.error(new TypeError("terminated")), failsAfterMs);
        }
      };
      return new Response(new ReadableStream({ start }));
    });
  }

  test("should return the analysed games that arrived in time", async () => {
    timeouts.lichessAnalysedGamesMs = 20;
    mockExport();

    const games = await fetchAnalysedGames("Bearer token", "DrNykterstein", "blitz", { max: 15 });

    expect(games.map(({ id }) => id)).toEqual(["first", "second"]);
  });

  test("should return the analysed games that arrived before the connection was lost", async () => {
    mockExport({ failsAfterMs: 20 });

    const games = await fetchAnalysedGames("Bearer token", "DrNykterstein", "blitz", { max: 15 });

    expect(games.map(({ id }) => id)).toEqual(["first", "second"]);
  });

  test("should not pass off a few of the player's games as all of them", async () => {
    timeouts.lichessGameExportMs = 20;
    mockExport();

    await expect(fetchGames("Bearer token", "DrNykterstein", "blitz", "white")).rejects.toMatchObject({
      name: "TimeoutError",
    });
  });
});
