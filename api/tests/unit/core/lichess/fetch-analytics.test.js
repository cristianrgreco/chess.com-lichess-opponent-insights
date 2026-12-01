import nock from "nock";
import { fetchAnalytics } from "@/core/lichess/fetch-analytics.js";
import { readFixture, readJsonFixture } from "../../../support/fixtures.js";

const neverStartedGame = JSON.stringify({ id: "noStart1", status: "noStart", players: { white: {}, black: {} } });

function mockLichess({ games = readFixture("lichess/games.ndjson"), delay = 0 } = {}) {
  const requests = { inFlight: 0, maxInFlight: 0, paths: [] };
  const reply = (path, body) => async () => {
    requests.paths.push(path);
    requests.inFlight++;
    requests.maxInFlight = Math.max(requests.maxInFlight, requests.inFlight);
    await new Promise((resolve) => setTimeout(resolve, delay));
    requests.inFlight--;
    return [200, body];
  };

  const lichess = nock("https://lichess.org/api", { reqheaders: { authorization: "Bearer token" } });
  lichess.get("/games/user/DrNykterstein").query(true).reply(reply("games", games));
  lichess.get("/user/DrNykterstein/perf/blitz").reply(reply("perf", readJsonFixture("lichess/perf-blitz.json")));
  lichess
    .get("/user/DrNykterstein/rating-history")
    .reply(reply("rating-history", readJsonFixture("lichess/rating-history.json")));
  return { lichess, requests };
}

test("should return analytics for the player's games", async () => {
  const { lichess } = mockLichess();

  const analytics = await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

  expect(analytics.performance).toEqual(expect.objectContaining({ currentRating: 1469.51, totalNumberOfGames: 9439 }));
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

test("should make one request at a time", async () => {
  const { requests } = mockLichess({ delay: 20 });

  await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

  expect(requests.maxInFlight).toEqual(1);
  expect(requests.paths).toEqual(["games", "perf", "rating-history"]);
});

test("should exclude games that never started", async () => {
  mockLichess({ games: `${neverStartedGame}\n${readFixture("lichess/games.ndjson")}` });

  const analytics = await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

  expect(analytics.games.stats.numberOfGames).toEqual(20);
  expect(analytics.games.moveTimes).toHaveLength(20);
});

test("should return analytics from a real export of a player's games", async () => {
  // 10 of thibault's blitz games as white: won 5 (1 by mate, 2 by resignation, 2 on time) and lost 5
  // (2 by mate, 3 by resignation). 3 were the Exchange Variation of the French Defense.
  mockLichess({ games: readFixture("lichess/user-games.ndjson") });

  const { games } = await fetchAnalytics("Bearer token", "DrNykterstein", "blitz", "white");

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
