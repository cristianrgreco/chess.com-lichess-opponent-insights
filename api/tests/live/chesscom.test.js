import { PLATFORM, playerUrl } from "@/core/chesscom/utils.js";
import { fetchFromUpstream } from "@/core/upstream.js";
import { fetchUserAnalytics } from "@/handlers/fetch-user-analytics.js";
import { expectValidAnalytics } from "../support/expect-valid-analytics.js";
import { unlikelyUsername } from "./unlikely-username.js";

async function analytics(username, gameType, colour) {
  const response = await fetchUserAnalytics({
    queryStringParameters: { platform: "chesscom", username, gameType, colour },
  });
  return { statusCode: response.statusCode, body: JSON.parse(response.body) };
}

test.each([
  ["leanbeansteenmachine", "blitz", "white"],
  ["leanbeansteenmachine", "blitz", "black"],
  ["Hikaru", "blitz", "black"],
  ["Hikaru", "bullet", "white"],
  ["Hikaru", "rapid", "white"],
])("should return analytics for %s (%s, %s)", async (username, gameType, colour) => {
  const { statusCode, body } = await analytics(username, gameType, colour);

  expect(statusCode).toEqual(200);
  expectValidAnalytics(body);
  expect(body.performance.currentRating).not.toBeNull();
});

test("should return a full set of games for a very active player", async () => {
  const { body } = await analytics("Hikaru", "blitz", "black");

  expect(body.games.stats.numberOfGames).toEqual(64);
  expect(body.performance.totalNumberOfGames).toEqual(64);
  expect(body.games.openings.length).toBeGreaterThan(1);
  expect(body.games.moveTimes.flat().length).toBeGreaterThan(64);
});

test("should say when it built a month of games, which the streak depends on", async () => {
  const { headers } = await fetchFromUpstream(PLATFORM, `${playerUrl("Hikaru")}/games/2026/11`);

  expect(Date.parse(headers.get("last-modified"))).toBeGreaterThan(Date.parse("2026-11-01"));
  expect(Date.parse(headers.get("last-modified"))).toBeLessThanOrEqual(Date.parse(headers.get("date")) + 1000);
});

test("should return 404 for a player that does not exist", async () => {
  const { statusCode } = await analytics(unlikelyUsername(), "blitz", "white");

  expect(statusCode).toEqual(404);
});
