import { calculateMoveTimeDurations, calculateResultRates, valuesForColour } from "@/analytics/analytics.js";

const CODES = { mate: "mate", resign: "resign", outOfTime: "outoftime" };

describe("calculateResultRates", () => {
  test("should return the fraction of games that ended each way", () => {
    expect(calculateResultRates(["mate", "resign", "resign", "stalemate"], CODES)).toEqual({
      mateRate: 0.25,
      resignRate: 0.5,
      outOfTimeRate: 0,
    });
  });

  test("should return null rates when there are no games", () => {
    expect(calculateResultRates([], CODES)).toEqual({ mateRate: null, resignRate: null, outOfTimeRate: null });
  });
});

describe("calculateMoveTimeDurations", () => {
  test("should return the time remaining before and time taken for each move after the first", () => {
    expect(calculateMoveTimeDurations([300, 299, 290.5])).toEqual([
      [300, 1],
      [299, 8.5],
    ]);
  });

  test("should add back the increment", () => {
    expect(calculateMoveTimeDurations([180, 181, 175], 2)).toEqual([
      [180, 1],
      [181, 8],
    ]);
  });

  test("should remove floating point errors", () => {
    expect(calculateMoveTimeDurations([299.1, 297.9])).toEqual([[299.1, 1.2]]);
  });

  test("should never return a negative time taken", () => {
    expect(calculateMoveTimeDurations([100, 105])).toEqual([[100, 0]]);
  });

  test("should return no durations for fewer than 2 moves", () => {
    expect(calculateMoveTimeDurations([])).toEqual([]);
    expect(calculateMoveTimeDurations([300])).toEqual([]);
  });
});

describe("valuesForColour", () => {
  test("should return white's and black's values from per-move values", () => {
    expect(valuesForColour([1, 2, 3, 4, 5], "white")).toEqual([1, 3, 5]);
    expect(valuesForColour([1, 2, 3, 4, 5], "black")).toEqual([2, 4]);
  });
});
