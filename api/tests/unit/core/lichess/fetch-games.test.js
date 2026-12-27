import nock from "nock";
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

test("should ask for the latest analysed games of the last six months, without their moves", async () => {
  vi.spyOn(Date, "now").mockReturnValue(Date.UTC(2026, 11, 27));
  const lichess = nock("https://lichess.org", { reqheaders: { authorization: "Bearer token" } })
    .get("/api/games/user/DrNykterstein")
    .query({
      max: "20",
      since: String(Date.UTC(2026, 5, 28)),
      rated: "true",
      perfType: "blitz",
      analysed: "true",
      accuracy: "true",
      moves: "false",
    })
    .reply(200, readFixture("lichess/games.ndjson"));

  const games = await fetchAnalysedGames("Bearer token", "DrNykterstein", "blitz");

  expect(games).toHaveLength(20);
  expect(lichess.isDone()).toBe(true);
});
