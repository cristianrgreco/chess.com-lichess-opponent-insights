const DEFAULT_RATES = { mateRate: 0.5, resignRate: 0.5, outOfTimeRate: 0 };
const NO_RATES = { mateRate: null, resignRate: null, outOfTimeRate: null };

export function createOpening(name, { win = 0, draw = 0, lose = 0, variations = {} } = {}) {
  return {
    name,
    insights: { numberOfGames: win + draw + lose, totals: { win, draw, lose }, results: {} },
    variations: Object.entries(variations).map(([variation, numberOfGames]) => ({
      name: variation,
      insights: { numberOfGames },
    })),
  };
}

export function createAnalytics({
  openings = [createOpening("Italian Game", { win: 30, draw: 6, lose: 24 })],
  moveTimes,
  win,
  lose,
  performance,
  puzzles,
  accuracy = { average: 76.4, numberOfGames: 20 },
} = {}) {
  return {
    games: {
      stats: { numberOfGames: 60, win: win ?? DEFAULT_RATES, lose: lose ?? DEFAULT_RATES },
      results: openings.flatMap(({ insights }) =>
        Object.entries(insights.totals).flatMap(([result, count]) => Array(count).fill(result)),
      ),
      openings,
      accuracy,
      moveTimes: moveTimes ?? Array(2).fill(createMoves({ start: 300, taken: 3, moves: 30 })),
    },
    performance: {
      lowestRating: 1000,
      highestRating: 1400,
      highestRatingDateTime: "2024-09-12T20:06:53.000Z",
      currentRating: 1200,
      totalNumberOfGames: 60,
      totalNumberOfDisconnects: 3,
      currentWinningStreak: 2,
      currentLosingStreak: 0,
      tilt: false,
      ...performance,
    },
    latestPuzzleRating: puzzles === undefined ? { value: 1800 } : puzzles,
  };
}

export function createAnalyticsWithoutGames() {
  return createAnalytics({
    openings: [],
    moveTimes: [],
    win: NO_RATES,
    lose: NO_RATES,
    accuracy: null,
    performance: { totalNumberOfGames: 0, totalNumberOfDisconnects: 0, currentWinningStreak: 0 },
  });
}

export function createMoves({ start, taken, moves }) {
  return Array.from({ length: moves }, (_, i) => [start - i * taken, taken]).filter(([left]) => left > 0);
}
