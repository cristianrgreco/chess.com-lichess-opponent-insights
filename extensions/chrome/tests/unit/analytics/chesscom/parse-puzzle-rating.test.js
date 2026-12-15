import { parsePuzzleRating } from "@/analytics/chesscom/parse-puzzle-rating.js";
import { readJsonFixture } from "../../../support/fixtures.js";

test("should return the most recent of the highest and lowest puzzle ratings", () => {
  const tactics = {
    highest: { rating: 570, date: 1656235930 },
    lowest: { rating: 412, date: 1613765585 },
  };

  expect(parsePuzzleRating({ tactics })).toEqual({ date: "2022-06-26T09:32:10.000Z", value: 570 });
  expect(parsePuzzleRating({ tactics: { highest: tactics.lowest, lowest: tactics.highest } })).toEqual({
    date: "2022-06-26T09:32:10.000Z",
    value: 570,
  });
});

test("should parse the puzzle rating from a real response", () => {
  expect(parsePuzzleRating(readJsonFixture("chesscom/stats.json"))).toEqual({
    date: "2021-01-03T13:00:45.000Z",
    value: 1739,
  });
});

test("should handle only one of the highest or lowest puzzle ratings", () => {
  expect(parsePuzzleRating({ tactics: { highest: { rating: 570, date: 1656235930 } } })).toEqual({
    date: "2022-06-26T09:32:10.000Z",
    value: 570,
  });
});

test("should return null when there are no puzzle ratings", () => {
  expect(parsePuzzleRating({})).toEqual(null);
  expect(parsePuzzleRating({ tactics: {} })).toEqual(null);
});
