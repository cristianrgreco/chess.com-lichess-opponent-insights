import {
  calculateMoveTimeDurations,
  calculateResultRates,
  describeStreak,
  isOnTilt,
  summariseAccuracy,
  valuesForColour,
} from "@/core/analytics.js";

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

describe("summariseAccuracy", () => {
  test("should average the games that have an accuracy, and count them", () => {
    expect(summariseAccuracy([80, undefined, 91, 0])).toEqual({ average: 57, numberOfGames: 3 });
  });

  test("should be null when no game has one", () => {
    expect(summariseAccuracy([undefined])).toBeNull();
    expect(summariseAccuracy([])).toBeNull();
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

describe("describeStreak", () => {
  const streak = (currentWinningStreak, currentLosingStreak) => ({ currentWinningStreak, currentLosingStreak });

  test.each([
    [[], streak(0, 0)],
    [["win"], streak(1, 0)],
    [["win", "win", "lose", "win"], streak(2, 0)],
    [["lose", "lose", "win", "lose"], streak(0, 2)],
    [["lose", "lose", "lose", "draw"], streak(0, 3)],
    [["lose", "draw", "lose", "lose"], streak(0, 1)],
    [["draw", "win"], streak(0, 0)],
  ])("should count how many of the newest results are the same: %j", (results, expected) => {
    expect(describeStreak(results)).toEqual(expected);
  });

  test.each([
    ["the newest games are missing", ["win", "lose"], 0],
    ["a winning streak reaches the gap", ["win", "win", "lose"], 2],
    ["a losing streak reaches the gap", ["lose", "lose", "lose"], 1],
    ["there are no games", [], 0],
  ])("should not know the streak when %s", (_, results, gamesBeforeGap) => {
    expect(describeStreak(results, gamesBeforeGap)).toEqual(streak(null, null));
  });

  test("should know the streak when it ended before the gap", () => {
    expect(describeStreak(["lose", "lose", "lose", "win", "win"], 4)).toEqual(streak(0, 3));
  });
});

describe("isOnTilt", () => {
  const MINUTE = 60_000;
  const isOnTiltAfter = (currentLosingStreak, minutes) =>
    isOnTilt({ currentLosingStreak }, Date.now() - minutes * MINUTE);

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test("should be true after three losses in a row in the last hour", () => {
    expect(isOnTiltAfter(3, 5)).toBe(true);
    expect(isOnTiltAfter(7, 59)).toBe(true);
  });

  test("should be false when they've had a break since, or lost fewer", () => {
    expect(isOnTiltAfter(3, 60)).toBe(false);
    expect(isOnTiltAfter(2, 5)).toBe(false);
  });

  test("should be false when the streak or the last game isn't known", () => {
    expect(isOnTiltAfter(null, 5)).toBe(false);
    expect(isOnTilt({ currentLosingStreak: 3 }, NaN)).toBe(false);
  });
});
