import {
  calculateMoveTimeDurations,
  calculateResultRates,
  describeStreak,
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
  const withResults = (results) => results.map((result) => ({ result, endedAt: 0 }));

  test.each([
    [[], streak(0, 0)],
    [["win"], streak(1, 0)],
    [["win", "win", "lose", "win"], streak(2, 0)],
    [["lose", "lose", "win", "lose"], streak(0, 2)],
    [["lose", "lose", "lose", "draw"], streak(0, 3)],
    [["lose", "draw", "lose", "lose"], streak(0, 1)],
    [["draw", "win"], streak(0, 0)],
  ])("should count how many of the newest results are the same: %j", (results, expected) => {
    expect(describeStreak(withResults(results))).toEqual({ ...expected, tilt: false });
  });

  test.each([
    ["the newest games are missing", ["win", "lose"], 0],
    ["a winning streak reaches the gap", ["win", "win", "lose"], 2],
    ["a losing streak reaches the gap", ["lose", "lose", "lose"], 1],
    ["there are no games", [], 0],
  ])("should not know the streak when %s", (_, results, gamesBeforeGap) => {
    expect(describeStreak(withResults(results), gamesBeforeGap)).toEqual({ ...streak(null, null), tilt: false });
  });

  test("should know the streak when it ended before the gap", () => {
    expect(describeStreak(withResults(["lose", "lose", "lose", "win", "win"]), 4)).toMatchObject(streak(0, 3));
  });
});

describe("tilt", () => {
  const MINUTE = 60_000;
  const isOnTilt = (minutesAgo, { results = minutesAgo.map(() => "lose"), gamesBeforeGap } = {}) =>
    describeStreak(
      minutesAgo.map((minutes, i) => ({ result: results[i], endedAt: Date.now() - minutes * MINUTE })),
      gamesBeforeGap,
    ).tilt;

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test("should be true after three losses in a row, up to now", () => {
    expect(isOnTilt([5, 20, 35])).toBe(true);
    expect(isOnTilt([59, 118, 177])).toBe(true);
  });

  test("should only look for a break between the last three", () => {
    expect(isOnTilt([5, 20, 35, 1000])).toBe(true);
  });

  test("should be false when they've had a break since, or between them", () => {
    expect(isOnTilt([60, 70, 80])).toBe(false);
    expect(isOnTilt([5, 65, 70])).toBe(false);
    expect(isOnTilt([5, 10, 1000])).toBe(false);
  });

  test("should be false after fewer losses, or three wins", () => {
    expect(isOnTilt([5, 20])).toBe(false);
    expect(isOnTilt([5, 20, 35], { results: ["lose", "lose", "win"] })).toBe(false);
    expect(isOnTilt([5, 20, 35], { results: ["win", "win", "win"] })).toBe(false);
  });

  test("should be false when the streak or a game's time isn't known", () => {
    expect(isOnTilt([5, 20, 35], { gamesBeforeGap: 1 })).toBe(false);
    expect(isOnTilt([5, 20, undefined])).toBe(false);
  });
});
