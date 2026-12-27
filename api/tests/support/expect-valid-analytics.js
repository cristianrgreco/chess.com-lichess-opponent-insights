const MIN_RATING = 100;
const MAX_RATING = 4000;

export function expectValidAnalytics(analytics) {
  expect(Object.keys(analytics).sort()).toEqual(["games", "latestPuzzleRating", "performance"]);
  expect(Object.keys(analytics.games).sort()).toEqual(["accuracy", "moveTimes", "openings", "results", "stats"]);

  expectValidPerformance(analytics.performance);
  expectValidPuzzleRating(analytics.latestPuzzleRating);
  expectValidGames(analytics.games);
  expectStreakToMatchResults(analytics.performance, analytics.games.results);
}

export function expectValidPerformance(performance) {
  const { lowestRating, highestRating, currentRating } = performance;
  for (const rating of [lowestRating, highestRating, currentRating]) {
    if (rating !== null) {
      expectRating(rating);
    }
  }
  if (lowestRating !== null && highestRating !== null) {
    expect(lowestRating).toBeLessThanOrEqual(highestRating);
  }
  for (const dateTime of [performance.lowestRatingDateTime, performance.highestRatingDateTime]) {
    if (dateTime !== null) {
      expectPastDate(dateTime);
    }
  }

  expectCount(performance.totalNumberOfGames);
  expectCount(performance.totalNumberOfDisconnects);
  expect(performance.totalNumberOfDisconnects).toBeLessThanOrEqual(performance.totalNumberOfGames);

  expectValidStreaks(performance);
}

function expectStreakToMatchResults({ currentWinningStreak, currentLosingStreak }, results) {
  if (currentWinningStreak === null) {
    return;
  }
  const streak = currentWinningStreak || currentLosingStreak;
  const result = currentWinningStreak ? "win" : "lose";
  expect(results.slice(0, streak)).toEqual(Array(streak).fill(result));
  if (streak > 0 && results.length > streak) {
    expect(results[streak]).not.toEqual(result);
  }
}

function expectValidStreaks({ currentWinningStreak, currentLosingStreak, tilt }) {
  if (currentWinningStreak === null) {
    expect(currentLosingStreak).toBeNull();
    expect(tilt).toBe(false);
    return;
  }
  expectCount(currentWinningStreak);
  expectCount(currentLosingStreak);
  expect(currentWinningStreak === 0 || currentLosingStreak === 0).toBe(true);
  expect(tilt).toBe(currentLosingStreak >= 3);
}

export function expectValidPuzzleRating(puzzleRating) {
  if (puzzleRating !== null) {
    expect(Object.keys(puzzleRating).sort()).toEqual(["date", "value"]);
    expectRating(puzzleRating.value);
    expectPastDate(puzzleRating.date);
  }
}

function expectValidGames({ stats, results, openings, moveTimes, accuracy }) {
  expectValidAccuracy(accuracy);
  expectCount(stats.numberOfGames);
  expect(stats.numberOfGames).toBeLessThanOrEqual(64);

  const totals = openings.reduce(
    (sum, { insights }) => ({
      win: sum.win + insights.totals.win,
      lose: sum.lose + insights.totals.lose,
      draw: sum.draw + insights.totals.draw,
    }),
    { win: 0, lose: 0, draw: 0 },
  );
  expect(totals.win + totals.lose + totals.draw).toEqual(stats.numberOfGames);
  for (const result of ["win", "draw", "lose"]) {
    expect(results.filter((aResult) => aResult === result)).toHaveLength(totals[result]);
  }
  expectValidRates(stats.win, totals.win);
  expectValidRates(stats.lose, totals.lose);

  const numberOfGamesPerOpening = openings.map((opening) => opening.insights.numberOfGames);
  expect(numberOfGamesPerOpening).toEqual([...numberOfGamesPerOpening].sort((a, b) => b - a));
  for (const opening of openings) {
    expect(opening.name).toEqual(expect.any(String));
    expectValidInsights(opening.insights);
    for (const variation of opening.variations) {
      expect(variation.name).toEqual(expect.any(String));
      expectValidInsights(variation.insights);
      expect(variation.insights.numberOfGames).toBeLessThanOrEqual(opening.insights.numberOfGames);
    }
  }

  expect(moveTimes).toHaveLength(stats.numberOfGames);
  for (const [timeRemaining, timeTaken] of moveTimes.flat()) {
    expect(timeRemaining).toBeGreaterThanOrEqual(0);
    expect(timeTaken).toBeGreaterThanOrEqual(0);
  }
}

function expectValidAccuracy(accuracy) {
  if (accuracy !== null) {
    expect(Object.keys(accuracy).sort()).toEqual(["average", "numberOfGames"]);
    expect(accuracy.average).toBeGreaterThanOrEqual(0);
    expect(accuracy.average).toBeLessThanOrEqual(100);
    expectCount(accuracy.numberOfGames);
    expect(accuracy.numberOfGames).toBeGreaterThan(0);
  }
}

function expectValidRates(rates, numberOfGames) {
  expect(Object.keys(rates).sort()).toEqual(["mateRate", "outOfTimeRate", "resignRate"]);
  const values = Object.values(rates);
  if (numberOfGames === 0) {
    expect(values).toEqual([null, null, null]);
  } else {
    for (const rate of values) {
      expect(rate).toBeGreaterThanOrEqual(0);
      expect(rate).toBeLessThanOrEqual(1);
    }
    expect(values.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(1 + 1e-9);
  }
}

function expectValidInsights({ numberOfGames, totals, results, accuracy }) {
  expect(numberOfGames).toBeGreaterThan(0);
  expect(totals.win + totals.lose + totals.draw).toEqual(numberOfGames);
  for (const result of ["win", "lose", "draw"]) {
    expect(Object.values(results[result]).reduce((a, b) => a + b, 0)).toEqual(totals[result]);
  }
  if (accuracy !== undefined) {
    expect(accuracy).toBeGreaterThanOrEqual(0);
    expect(accuracy).toBeLessThanOrEqual(100);
  }
}

function expectRating(rating) {
  expect(rating).toBeGreaterThanOrEqual(MIN_RATING);
  expect(rating).toBeLessThanOrEqual(MAX_RATING);
}

function expectCount(value) {
  expect(Number.isInteger(value)).toBe(true);
  expect(value).toBeGreaterThanOrEqual(0);
}

function expectPastDate(dateTime) {
  const time = new Date(dateTime).getTime();
  expect(time).toBeGreaterThan(new Date("2005-01-01").getTime());
  expect(time).toBeLessThanOrEqual(Date.now());
}
