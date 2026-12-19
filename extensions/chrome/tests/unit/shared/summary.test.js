import { regularOpenings, summarise } from "@/shared/summary.js";
import { createAnalytics, createAnalyticsWithoutGames, createMoves, createOpening } from "../analytics.js";

const counts = (endings) => Object.fromEntries(endings.map(({ key, count }) => [key, count]));

describe("results", () => {
  test("adds up the results of every opening", () => {
    const summary = summarise(
      createAnalytics({
        openings: [
          createOpening("Italian Game", { win: 5, draw: 1, lose: 2 }),
          createOpening("Scotch Game", { win: 1, lose: 1 }),
        ],
      }),
    );

    expect(summary).toMatchObject({ games: 10, win: 6, draw: 1, lose: 3, winRate: 0.6 });
  });

  test("groups wins, then draws, then losses, whatever order the games were played in", () => {
    const analytics = createAnalytics({ openings: [createOpening("Scotch Game", { win: 2, draw: 1, lose: 1 })] });
    analytics.games.results = ["lose", "win", "draw", "win"];

    expect(summarise(analytics).results).toEqual(["win", "win", "draw", "lose"]);
  });

  test("has no win rate without games", () => {
    expect(summarise(createAnalyticsWithoutGames())).toMatchObject({ games: 0, winRate: null, clock: null });
  });
});

describe("openings", () => {
  test("merges lines of the same opening and sorts by number of games", () => {
    const { openings } = summarise(
      createAnalytics({
        openings: [
          createOpening("Scotch Game", { win: 3 }),
          createOpening("Indian Game 2.Bf4 g6", { win: 2, lose: 1 }),
          createOpening("Indian Game 2.Bf4 d6", { draw: 1, lose: 1 }),
        ],
      }),
    );

    expect(openings).toEqual([
      { label: "Indian Game", name: "Indian Game", games: 5, win: 2, draw: 1, lose: 2, accuracy: null },
      { label: "Scotch Game", name: "Scotch Game", games: 3, win: 3, draw: 0, lose: 0, accuracy: null },
    ]);
  });

  test("keeps the accuracy that only Lichess provides", () => {
    const openings = [createOpening("Scotch Game", { win: 3, accuracy: 81.4 })];

    expect(summarise(createAnalytics({ openings })).openings[0].accuracy).toEqual(81.4);
  });

  test("lists openings played at least three times", () => {
    const summary = summarise(
      createAnalytics({
        openings: [createOpening("Scotch Game", { win: 3 }), createOpening("Vienna Game", { win: 2 })],
      }),
    );

    expect(regularOpenings(summary).map(({ label }) => label)).toEqual(["Scotch Game"]);
  });

  test("falls back to the most played opening when none is regular", () => {
    const summary = summarise(
      createAnalytics({
        openings: [createOpening("Vienna Game", { win: 2 }), createOpening("Scotch Game", { win: 1 })],
      }),
    );

    expect(regularOpenings(summary).map(({ label }) => label)).toEqual(["Vienna Game"]);
  });
});

describe("endings", () => {
  test("shares out every win and loss between the ways games end", () => {
    const { wins, losses } = summarise(
      createAnalytics({
        openings: [createOpening("Italian Game", { win: 32, lose: 24 })],
        win: { mateRate: 0.45, resignRate: 0.4, outOfTimeRate: 0.1 },
        lose: { mateRate: 0.25, resignRate: 0.5, outOfTimeRate: 0.2 },
      }),
    );

    expect(counts(wins)).toEqual({ mate: 14, resign: 13, time: 3, other: 2 });
    expect(counts(losses)).toEqual({ mate: 6, resign: 12, time: 5, other: 1 });
  });

  test("has no other endings when the known ones cover every game", () => {
    const { wins } = summarise(createAnalytics({ win: { mateRate: 0.1, resignRate: 0.2, outOfTimeRate: 0.7 } }));

    expect(wins.at(-1)).toMatchObject({ key: "other", rate: 0, count: 0 });
  });

  test("counts nothing when there are no wins", () => {
    const { wins } = summarise(
      createAnalytics({
        openings: [createOpening("Italian Game", { lose: 3 })],
        win: { mateRate: null, resignRate: null, outOfTimeRate: null },
      }),
    );

    expect(counts(wins)).toEqual({ mate: 0, resign: 0, time: 0, other: 0 });
  });
});

describe("clock", () => {
  test("groups moves by the time left", () => {
    const { clock } = summarise(
      createAnalytics({
        moveTimes: [
          [
            [300, 1],
            [299, 1],
            [160, 12],
            [10, 0.4],
          ],
        ],
      }),
    );

    expect(clock.start).toEqual(300);
    expect(clock.columns[0]).toMatchObject({ from: 300, to: 270, moves: 2, median: 1 });
    expect(clock.columns[4]).toMatchObject({ from: 180, to: 150, moves: 1, median: 12 });
    expect(clock.columns[9]).toMatchObject({ from: 30, to: 0, moves: 1, median: 0.4 });
    expect(clock.columns[1]).toMatchObject({ moves: 0, median: null });
  });

  test("shades how often each length of think happens", () => {
    const moves = [1, 1, 1, 3, 12].map((taken) => [300, taken]);
    const [{ bands }] = summarise(createAnalytics({ moveTimes: [moves, moves] })).clock.columns;

    expect(bands.map(({ share }) => share)).toEqual([0.2, 0, 0.2, 0.6]);
    expect(bands[3].shade).toEqual(1);
    expect(bands[0].shade).toBeGreaterThan(0);
    expect(bands[0].shade).toBeLessThan(0.5);
    expect(bands[1].shade).toEqual(0);
  });

  test("uses the time control played most often", () => {
    const { clock } = summarise(
      createAnalytics({
        moveTimes: [
          createMoves({ start: 300, taken: 5, moves: 40 }),
          createMoves({ start: 182, taken: 3, moves: 20 }),
          createMoves({ start: 180, taken: 3, moves: 20 }),
          [],
        ],
      }),
    );

    expect(clock.start).toEqual(180);
    expect(clock.columns.reduce((total, { moves }) => total + moves, 0)).toEqual(40);
  });

  test("is missing when no move times are known", () => {
    expect(summarise(createAnalytics({ moveTimes: [[], []] })).clock).toBeNull();
  });
});

describe("performance", () => {
  test("rounds ratings down and works out the disconnect rate", () => {
    const summary = summarise(createAnalytics({ performance: { currentRating: 1843.6, highestRating: 1987 } }));

    expect(summary).toMatchObject({ rating: 1843, peak: 1987, puzzles: 1800, disconnects: 0.05 });
  });

  test("leaves out what isn't known", () => {
    const summary = summarise(
      createAnalytics({
        puzzles: null,
        performance: {
          currentRating: null,
          highestRating: null,
          totalNumberOfGames: 0,
          currentWinningStreak: null,
          currentLosingStreak: null,
        },
      }),
    );

    expect(summary).toMatchObject({ rating: null, peak: null, puzzles: null, disconnects: null, streak: null });
  });

  test.each([
    [{ currentWinningStreak: 3, currentLosingStreak: 0 }, 3],
    [{ currentWinningStreak: 0, currentLosingStreak: 4 }, -4],
    [{ currentWinningStreak: 0, currentLosingStreak: 0 }, 0],
  ])("turns %o into a streak of %i", (performance, streak) => {
    expect(summarise(createAnalytics({ performance })).streak).toEqual(streak);
  });
});
