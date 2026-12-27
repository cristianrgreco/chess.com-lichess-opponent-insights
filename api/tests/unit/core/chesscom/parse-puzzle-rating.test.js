import { parsePuzzleRating } from "@/core/chesscom/parse-puzzle-rating.js";
import { readJsonFixture } from "../../../support/fixtures.js";

test("should return the highest puzzle rating, even when the lowest is more recent", () => {
  const tactics = {
    highest: { rating: 570, date: 1613765585 },
    lowest: { rating: 412, date: 1656235930 },
  };

  expect(parsePuzzleRating({ tactics })).toEqual({ date: "2021-02-19T20:13:05.000Z", value: 570 });
});

test("should parse the puzzle rating from a real response", () => {
  expect(parsePuzzleRating(readJsonFixture("chesscom/stats.json"))).toEqual({
    date: "2021-01-03T13:00:45.000Z",
    value: 1739,
  });
});

test("should return null when there are no puzzle ratings", () => {
  expect(parsePuzzleRating({})).toEqual(null);
  expect(parsePuzzleRating({ tactics: {} })).toEqual(null);
  expect(parsePuzzleRating({ tactics: { lowest: { rating: 412, date: 1613765585 } } })).toEqual(null);
});
