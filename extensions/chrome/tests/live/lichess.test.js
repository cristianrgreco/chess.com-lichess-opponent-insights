import { fetchUserAnalytics } from "@/shared/api.js";
import { expectValidAnalytics, unlikelyUsername } from "./invariants.js";

const analytics = (username, gameType, colour) => fetchUserAnalytics("lichess", username, colour, gameType);

test.each([
  ["thibault", "blitz", "white"],
  ["DrNykterstein", "bullet", "black"],
  ["penguingim1", "ultraBullet", "white"],
])("looks up %s (%s, %s) without a token", async (username, gameType, colour) => {
  const result = await analytics(username, gameType, colour);

  expectValidAnalytics(result);
  expect(result.games.stats.numberOfGames).toBeGreaterThan(0);
  expect(result.performance.currentRating).not.toBeNull();
});

test("stops at 64 games, though Lichess sends them in batches of 30", async () => {
  const result = await analytics("DrNykterstein", "blitz", "white");

  expect(result.games.results).toHaveLength(64);
});

test("finds the puzzle rating of a player who does puzzles", async () => {
  const result = await analytics("thibault", "blitz", "white");

  expect(result.latestPuzzleRating).not.toBeNull();
});

test("fails with a 404 for a player that does not exist", async () => {
  await expect(analytics(unlikelyUsername(), "blitz", "white")).rejects.toMatchObject({ status: 404 });
});
