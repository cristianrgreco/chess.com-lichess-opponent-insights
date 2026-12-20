import { ratingBand } from "@/core/rating-band.js";

test.each([
  [400, "400-599"],
  [1199.99, "1000-1199"],
  [1200, "1200-1399"],
  [1399, "1200-1399"],
  [150, "0-199"],
])("should put a rating of %d in the band %s", (currentRating, band) => {
  expect(ratingBand({ currentRating, totalNumberOfGames: 12 })).toEqual(band);
});

test("should be unrated without a rating", () => {
  expect(ratingBand({ currentRating: null, totalNumberOfGames: 12 })).toEqual("unrated");
});

test("should be unrated when Lichess gives its default rating to a player without games", () => {
  expect(ratingBand({ currentRating: 1500, totalNumberOfGames: 0 })).toEqual("unrated");
});
