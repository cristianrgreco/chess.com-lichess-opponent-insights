import { vi } from "vitest";
import nock from "nock";
import { timeouts } from "@/core/upstream.js";
import { fetchUserAnalytics } from "@/handlers/fetch-user-analytics.js";
import { readFixture, readJsonFixture } from "../../support/fixtures.js";

const CORS = { "Access-Control-Allow-Origin": "*" };

function event(params, headers = {}) {
  return { queryStringParameters: params, headers };
}

const lichessParams = { platform: "lichess", username: "DrNykterstein", gameType: "blitz", colour: "white" };
const chesscomParams = { platform: "chesscom", username: "leanbeansteenmachine", gameType: "blitz", colour: "white" };
const lichessAuth = { Authorization: "Bearer token" };

function mockLichess({ gamesStatus = 200 } = {}) {
  const lichess = nock("https://lichess.org/api", { reqheaders: { authorization: "Bearer token" } });
  lichess
    .get("/games/user/DrNykterstein")
    .query(true)
    .reply(gamesStatus, gamesStatus === 200 ? readFixture("lichess/games.ndjson") : {});
  if (gamesStatus === 200) {
    lichess.get("/user/DrNykterstein/perf/blitz").reply(200, readJsonFixture("lichess/perf-blitz.json"));
    lichess.get("/user/DrNykterstein/rating-history").reply(200, readJsonFixture("lichess/rating-history.json"));
  }
  return lichess;
}

function mockChesscom() {
  const chesscom = nock("https://api.chess.com/pub/player/leanbeansteenmachine");
  chesscom.get("/stats").reply(200, readJsonFixture("chesscom/stats.json"));
  chesscom.get("/games/archives").reply(200, readJsonFixture("chesscom/archives.json"));
  for (const month of ["2026/01", "2024/09", "2023/08"]) {
    chesscom.get(`/games/${month}`).reply(200, readJsonFixture(`chesscom/games-${month.replace("/", "-")}.json`));
  }
  return chesscom;
}

describe("Lichess", () => {
  test("should return analytics", async () => {
    const lichess = mockLichess();

    const response = await fetchUserAnalytics(event(lichessParams, lichessAuth));

    expect(response.statusCode).toEqual(200);
    expect(response.headers).toEqual({ ...CORS, "Content-Type": "application/json" });
    const body = JSON.parse(response.body);
    expect(Object.keys(body).sort()).toEqual(["games", "latestPuzzleRating", "performance"]);
    expect(Object.keys(body.games).sort()).toEqual(["moveTimes", "openings", "results", "stats"]);
    expect(body.games.stats.numberOfGames).toEqual(20);
    expect(lichess.isDone()).toBe(true);
  });

  test("should log the opponent's rating band", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    mockLichess();

    await fetchUserAnalytics(event(lichessParams, lichessAuth));

    expect(log).toHaveBeenCalledWith("Opponent rating: 1400-1599");
  });

  test("should accept a lower case authorization header", async () => {
    mockLichess();

    const response = await fetchUserAnalytics(event(lichessParams, { authorization: "Bearer token" }));

    expect(response.statusCode).toEqual(200);
  });

  test("should return 401 without an access token, without calling Lichess", async () => {
    const response = await fetchUserAnalytics(event(lichessParams));

    expect(response.statusCode).toEqual(401);
    expect(response.headers).toEqual(expect.objectContaining(CORS));
    expect(JSON.parse(response.body)).toEqual({ message: expect.any(String) });
  });

  test.each([
    [401, 401],
    [404, 404],
    [429, 429],
    [500, 502],
    [503, 502],
  ])("should map a Lichess %i to a %i", async (lichessStatus, expectedStatus) => {
    mockLichess({ gamesStatus: lichessStatus });

    const response = await fetchUserAnalytics(event(lichessParams, lichessAuth));

    expect(response.statusCode).toEqual(expectedStatus);
    expect(response.headers).toEqual(expect.objectContaining(CORS));
    expect(JSON.parse(response.body)).toEqual({ message: expect.any(String) });
  });

  test("should return 502 when Lichess cannot be reached", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    nock("https://lichess.org").get(/.*/).replyWithError("connection reset");

    const response = await fetchUserAnalytics(event(lichessParams, lichessAuth));

    expect(response.statusCode).toEqual(502);
  });

  test("should accept every Lichess game type", async () => {
    for (const gameType of ["ultraBullet", "bullet", "blitz", "rapid", "classical", "correspondence"]) {
      nock("https://lichess.org").get(/.*/).reply(404);
      const response = await fetchUserAnalytics(event({ ...lichessParams, gameType }, lichessAuth));
      expect(response.statusCode).toEqual(404);
    }
  });
});

describe("Chess.com", () => {
  test("should return analytics", async () => {
    const chesscom = mockChesscom();

    const response = await fetchUserAnalytics(event(chesscomParams));

    expect(response.statusCode).toEqual(200);
    const body = JSON.parse(response.body);
    expect(body.performance.totalNumberOfGames).toEqual(5);
    expect(body.games.stats.numberOfGames).toEqual(5);
    expect(chesscom.isDone()).toBe(true);
  });

  test("should log the opponent's rating band", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    mockChesscom();

    await fetchUserAnalytics(event(chesscomParams));

    expect(log).toHaveBeenCalledWith("Opponent rating: 1000-1199");
  });

  test("should log an opponent as unrated when the ratings can't be fetched", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const chesscom = nock("https://api.chess.com/pub/player/leanbeansteenmachine");
    chesscom.get("/stats").reply(500, {});
    chesscom.get("/games/archives").reply(200, { archives: [] });

    await fetchUserAnalytics(event(chesscomParams));

    expect(log).toHaveBeenCalledWith("Opponent rating: unrated");
  });

  test("should trim the username", async () => {
    mockChesscom();

    const response = await fetchUserAnalytics(event({ ...chesscomParams, username: " leanbeansteenmachine\n" }));

    expect(response.statusCode).toEqual(200);
  });

  test.each([
    [404, 404],
    [410, 404],
    [429, 429],
    [500, 502],
  ])("should map a Chess.com %i to a %i", async (chesscomStatus, expectedStatus) => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const chesscom = nock("https://api.chess.com/pub/player/leanbeansteenmachine");
    chesscom.get("/stats").reply(chesscomStatus, {});
    chesscom.get("/games/archives").reply(chesscomStatus, {});

    const response = await fetchUserAnalytics(event(chesscomParams));

    expect(response.statusCode).toEqual(expectedStatus);
    expect(chesscom.isDone()).toBe(true);
  });

  test("should return 502, not 404, when none of an existing player's games can be fetched", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    const chesscom = nock("https://api.chess.com/pub/player/leanbeansteenmachine");
    chesscom.get("/stats").reply(200, readJsonFixture("chesscom/stats.json"));
    chesscom.get("/games/archives").reply(200, readJsonFixture("chesscom/archives.json"));
    chesscom
      .get(/\/games\/\d{4}\/\d{2}/)
      .times(3)
      .reply(404, {});

    const response = await fetchUserAnalytics(event(chesscomParams));

    expect(response.statusCode).toEqual(502);
  });

  test("should return 504, with CORS headers, when Chess.com takes too long to respond", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const defaults = { ...timeouts };
    timeouts.requestMs = 50;
    timeouts.chesscomStatsMs = 50;
    vi.spyOn(globalThis, "fetch").mockImplementation(
      (url, { signal }) =>
        new Promise((resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason))),
    );

    const response = await fetchUserAnalytics(event(chesscomParams)).finally(() => Object.assign(timeouts, defaults));

    expect(response.statusCode).toEqual(504);
    expect(response.headers).toMatchObject(CORS);
    expect(JSON.parse(response.body).message).toMatch(/took too long/);
  });

  test("should return 504 when reading a Chess.com response takes too long", async () => {
    const tooSlow = new DOMException("The operation was aborted due to timeout", "TimeoutError");
    vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: true, json: () => Promise.reject(tooSlow) });

    const response = await fetchUserAnalytics(event(chesscomParams));

    expect(response.statusCode).toEqual(504);
  });

  test("should return 502 when Chess.com responds with something unexpected", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    const chesscom = nock("https://api.chess.com/pub/player/leanbeansteenmachine");
    chesscom.get("/stats").reply(200, "<html>Just a moment...</html>");
    chesscom.get("/games/archives").reply(200, "<html>Just a moment...</html>");

    const response = await fetchUserAnalytics(event(chesscomParams));

    expect(response.statusCode).toEqual(502);
    expect(chesscom.isDone()).toBe(true);
  });
});

describe("validation", () => {
  test.each([
    ["no query parameters", null],
    ["no platform", { ...chesscomParams, platform: undefined }],
    ["an unknown platform", { ...chesscomParams, platform: "chess24" }],
    ["a platform that every object has", { ...chesscomParams, platform: "constructor" }],
    ["no username", { ...chesscomParams, username: undefined }],
    ["an empty username", { ...chesscomParams, username: "" }],
    ["a username that is a path", { ...chesscomParams, username: "../../admin" }],
    ["a username with a query", { ...chesscomParams, username: "name?x=1" }],
    ["no game type", { ...chesscomParams, gameType: undefined }],
    ["a game type the platform does not have", { ...chesscomParams, gameType: "classical" }],
    ["a Lichess game type with the wrong case", { ...lichessParams, gameType: "Blitz" }],
    ["no colour", { ...chesscomParams, colour: undefined }],
    ["an unknown colour", { ...chesscomParams, colour: "red" }],
  ])("should return 400 for %s", async (_, params) => {
    const response = await fetchUserAnalytics(event(params, lichessAuth));

    expect(response.statusCode).toEqual(400);
    expect(response.headers).toEqual(expect.objectContaining(CORS));
    expect(JSON.parse(response.body)).toEqual({ message: expect.any(String) });
  });
});

test("should count each answer without saying who was looked up", async () => {
  const written = vi.spyOn(process.stdout, "write").mockReturnValue(true);

  await fetchUserAnalytics(event({ ...chesscomParams, username: "Gotham Chess" }));

  const lines = written.mock.calls.map(([line]) => line).filter((line) => line.startsWith('{"_aws"'));
  expect(lines).toHaveLength(1);
  expect(JSON.parse(lines[0])).toMatchObject({ RejectedLookups: 1 });
  expect(lines[0]).not.toContain("Gotham");
});
