import { parsePuzzleRating } from "@/core/lichess/parse-puzzle-rating.js";
import { readJsonFixture } from "../../../support/fixtures.js";

test("should return the latest puzzle rating from a real rating history", () => {
  // The latest puzzle point is [2026, 10, 24, 1876], where months are 0-based
  expect(parsePuzzleRating(readJsonFixture("lichess/rating-history.json"))).toEqual({
    date: "2026-11-24T00:00:00.000Z",
    value: 1876,
  });
});

test("should support the older name for the puzzle rating history", () => {
  const ratingHistory = [{ name: "Puzzles", points: [[2024, 0, 31, 1500]] }];

  expect(parsePuzzleRating(ratingHistory)).toEqual({ date: "2024-01-31T00:00:00.000Z", value: 1500 });
});

test("should return null when the player has no puzzle rating", () => {
  expect(parsePuzzleRating([])).toBeNull();
  expect(parsePuzzleRating([{ name: "blitz", points: [[2024, 0, 31, 1500]] }])).toBeNull();
  expect(parsePuzzleRating([{ name: "puzzle", points: [] }])).toBeNull();
});
