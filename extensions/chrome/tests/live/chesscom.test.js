import { fetchUserAnalytics } from "@/shared/api.js";
import { expectValidAnalytics, unlikelyUsername } from "./invariants.js";
import { responses } from "./setup.js";

const analytics = (username, gameType, colour) => fetchUserAnalytics("chesscom", username, colour, gameType);

test.each([
  ["leanbeansteenmachine", "blitz", "white"],
  ["leanbeansteenmachine", "blitz", "black"],
  ["Hikaru", "blitz", "black"],
  ["Hikaru", "bullet", "white"],
  ["Hikaru", "rapid", "white"],
])("looks up %s (%s, %s)", async (username, gameType, colour) => {
  const result = await analytics(username, gameType, colour);

  expectValidAnalytics(result);
  expect(result.performance.currentRating).not.toBeNull();
});

test("looks up a full set of games for a very active player", async () => {
  const result = await analytics("Hikaru", "blitz", "black");

  expect(result.games.stats.numberOfGames).toEqual(64);
  expect(result.performance.totalNumberOfGames).toEqual(64);
  expect(result.games.openings.length).toBeGreaterThan(1);
  expect(result.games.moveTimes.flat().length).toBeGreaterThan(64);
});

test("lets a page on www.chess.com read every response, redirects included", async () => {
  await analytics("Hikaru", "blitz", "white");

  expect(responses.length).toBeGreaterThanOrEqual(3);
  for (const response of responses) {
    expect(response, response.url).toMatchObject({ allowedOrigin: "*" });
  }
});

test("fails with a 404 for a player that does not exist", async () => {
  await expect(analytics(unlikelyUsername(), "blitz", "white")).rejects.toMatchObject({ status: 404 });
});
