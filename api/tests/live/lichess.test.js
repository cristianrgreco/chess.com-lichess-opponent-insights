import { fetchPerformance } from "@/core/lichess/fetch-performance.js";
import { fetchRatingHistory } from "@/core/lichess/fetch-rating-history.js";
import { fetchStreak } from "@/core/lichess/fetch-streak.js";
import { parsePerformance } from "@/core/lichess/parse-performance.js";
import { parsePuzzleRating } from "@/core/lichess/parse-puzzle-rating.js";
import { fetchUserAnalytics } from "@/handlers/fetch-user-analytics.js";
import {
  expectValidAnalytics,
  expectValidPerformance,
  expectValidPuzzleRating,
  expectValidStreaks,
} from "../support/expect-valid-analytics.js";
import { unlikelyUsername } from "./unlikely-username.js";

const authorisation = process.env.LICHESS_PAT ? `Bearer ${process.env.LICHESS_PAT}` : undefined;

describe("performance and rating history (no authentication needed)", () => {
  test.each(["thibault", "DrNykterstein"])("should parse the performance of %s", async (username) => {
    const performance = parsePerformance(await fetchPerformance(undefined, username, "blitz"));

    expectValidPerformance(performance);
    expect(performance.currentRating).not.toBeNull();
    expect(performance.totalNumberOfGames).toBeGreaterThan(0);
  });

  test("should parse an UltraBullet performance", async () => {
    const performance = parsePerformance(await fetchPerformance(undefined, "penguingim1", "ultraBullet"));

    expectValidPerformance(performance);
    expect(performance.totalNumberOfGames).toBeGreaterThan(0);
  });

  test("should count a streak up to the game that they played last", async () => {
    const { stat } = await fetchPerformance(undefined, "thibault", "blitz");
    const streak = await fetchStreak(undefined, "thibault", "blitz", {
      lastPlayed: stat.playStreak.lastDate,
      latestGames: [],
      colour: "white",
    });

    expectValidStreaks(streak);
    expect(streak.currentWinningStreak).not.toBeNull();
  });

  test("should parse a rating history", async () => {
    expectValidPuzzleRating(parsePuzzleRating(await fetchRatingHistory(undefined, "DrNykterstein")));
  });

  test("should fail with a 404 for a player that does not exist", async () => {
    await expect(fetchPerformance(undefined, unlikelyUsername(), "blitz")).rejects.toMatchObject({ status: 404 });
  });
});

describe.skipIf(!authorisation)("analytics (needs LICHESS_PAT)", () => {
  async function analytics(username, gameType, colour) {
    const response = await fetchUserAnalytics({
      headers: { Authorization: authorisation },
      queryStringParameters: { platform: "lichess", username, gameType, colour },
    });
    return { statusCode: response.statusCode, body: JSON.parse(response.body) };
  }

  test.each([
    ["thibault", "blitz", "white"],
    ["DrNykterstein", "bullet", "black"],
    ["penguingim1", "ultraBullet", "white"],
  ])("should return analytics for %s (%s, %s)", async (username, gameType, colour) => {
    const { statusCode, body } = await analytics(username, gameType, colour);

    expect(statusCode).toEqual(200);
    expectValidAnalytics(body);
    expect(body.games.stats.numberOfGames).toBeGreaterThan(0);
  });

  test("should return the puzzle rating of a player who does puzzles", async () => {
    const puzzleRating = parsePuzzleRating(await fetchRatingHistory(authorisation, "thibault"));

    expect(puzzleRating).not.toBeNull();
    expectValidPuzzleRating(puzzleRating);
  });

  test("should return 404 for a player that does not exist", async () => {
    expect((await analytics(unlikelyUsername(), "blitz", "white")).statusCode).toEqual(404);
  });

  test("should return 401 for an invalid access token", async () => {
    const response = await fetchUserAnalytics({
      headers: { Authorization: "Bearer lip_invalid" },
      queryStringParameters: { platform: "lichess", username: "thibault", gameType: "blitz", colour: "white" },
    });

    expect(response.statusCode).toEqual(401);
  });
});
