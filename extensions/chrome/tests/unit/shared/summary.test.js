import { regularOpenings, summarise } from "@/shared/summary.js";
import { createAnalytics, createAnalyticsWithoutGames, createMoves, createOpening } from "../../analytics.js";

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
  test("merges openings that only differ by their moves, and sorts by number of games", () => {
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
      { name: "Indian Game", games: 5, win: 2, draw: 1, lose: 2, variations: [] },
      { name: "Scotch Game", games: 3, win: 3, draw: 0, lose: 0, variations: [] },
    ]);
  });

  test("groups Chess.com's openings by their main name, with the variations played at least three times", () => {
    const { openings } = summarise(
      createAnalytics({
        openings: [
          createOpening("Sicilian Defense Alapin Variation 2...d5", { win: 2 }),
          createOpening("Sicilian Defense Closed", { win: 1, lose: 2 }),
          createOpening("Sicilian Defense Alapin Variation 2...Nc6", { win: 1, draw: 1 }),
          createOpening("Sicilian Defense Bowdler Attack", { lose: 2 }),
          createOpening("Sicilian Defense", { lose: 1 }),
        ],
      }),
    );

    expect(openings).toEqual([
      {
        name: "Sicilian Defense",
        games: 10,
        win: 4,
        draw: 1,
        lose: 5,
        variations: [
          { name: "Alapin", games: 4 },
          { name: "Closed", games: 3 },
        ],
      },
    ]);
  });

  test("groups Lichess's variations by their main name, leaving out those played fewer than three times", () => {
    const variations = {
      "Giuoco Piano": 2,
      "Giuoco Pianissimo, Normal": 2,
      "Giuoco Pianissimo, Canal Variation": 2,
      "Classical Variation": 3,
    };
    const { openings } = summarise(
      createAnalytics({ openings: [createOpening("Italian Game", { win: 9, variations })] }),
    );

    expect(openings[0].games).toEqual(9);
    expect(openings[0].variations).toEqual([
      { name: "Giuoco Pianissimo", games: 4 },
      { name: "Classical", games: 3 },
    ]);
  });

  test("lists openings played at least three times", () => {
    const summary = summarise(
      createAnalytics({
        openings: [createOpening("Scotch Game", { win: 3 }), createOpening("Vienna Game", { win: 2 })],
      }),
    );

    expect(regularOpenings(summary).map(({ name }) => name)).toEqual(["Scotch Game"]);
  });

  test("falls back to the most played opening when none is regular", () => {
    const summary = summarise(
      createAnalytics({
        openings: [createOpening("Vienna Game", { win: 2 }), createOpening("Scotch Game", { win: 1 })],
      }),
    );

    expect(regularOpenings(summary).map(({ name }) => name)).toEqual(["Vienna Game"]);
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

  describe("compares each part of the clock with the slowest", () => {
    const moves = (count, timeLeft, taken) => Array(count).fill([timeLeft, taken]);
    const columnsFor = (...game) => summarise(createAnalytics({ moveTimes: [game.flat()] })).clock.columns;

    test("by the height and shade of its column", () => {
      const columns = columnsFor(moves(15, 300, 2), moves(15, 250, 8), moves(15, 200, 4));

      expect(columns.map(({ height }) => height)).toEqual([0.25, 1, 0, 0.5, 0, 0, 0, 0, 0, 0]);
      expect(columns.map(({ isSlowest }) => isSlowest).indexOf(true)).toEqual(1);
      expect(columns[1].shade).toBeGreaterThan(columns[0].shade);
      expect(columns[3].shade).toEqual(columns[0].shade);
    });

    test("without letting a few long thinks count as the slowest", () => {
      const columns = columnsFor(moves(15, 300, 2), moves(15, 250, 4), moves(14, 20, 30));

      expect(columns[1]).toMatchObject({ isSlowest: true, height: 1 });
      expect(columns[9]).toMatchObject({ isSlowest: false, height: 1, enoughMoves: false });
      expect(columns[9].shade).toBeLessThan(columns[0].shade);
    });

    test("even when every part has only a few moves", () => {
      const columns = columnsFor(moves(1, 300, 2), moves(1, 250, 4));

      expect(columns[1]).toMatchObject({ isSlowest: true, height: 1, enoughMoves: false });
      expect(new Set(columns.map(({ shade }) => shade)).size).toEqual(1);
    });

    test("when every move was instant", () => {
      expect(columnsFor(moves(20, 300, 0)).every(({ height }) => height === 0)).toEqual(true);
    });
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

describe("accuracy", () => {
  test("is the average of the opponent's analysed games", () => {
    const accuracy = { average: 81.4, numberOfGames: 3 };

    expect(summarise(createAnalytics({ accuracy })).accuracy).toEqual({ average: 81.4, games: 3 });
  });

  test.each([
    ["fewer than three games were analysed", { average: 81.4, numberOfGames: 2 }],
    ["none were", null],
    ["the API doesn't return it yet", undefined],
  ])("is unknown when %s", (_, accuracy) => {
    const analytics = createAnalytics();
    analytics.games.accuracy = accuracy;

    expect(summarise(analytics).accuracy).toBeNull();
  });
});

describe("performance", () => {
  test("rounds ratings down and works out the disconnect rate", () => {
    const summary = summarise(createAnalytics({ performance: { currentRating: 1843.6, highestRating: 1987 } }));

    expect(summary).toMatchObject({ rating: 1843, peak: 1987, puzzles: 1800, disconnects: 0.05 });
  });

  test("has no disconnect rate for fewer than ten games, where one would be a large share", () => {
    const disconnectsIn = (totalNumberOfGames) =>
      summarise(createAnalytics({ performance: { totalNumberOfGames, totalNumberOfDisconnects: 1 } })).disconnects;

    expect(disconnectsIn(9)).toBeNull();
    expect(disconnectsIn(10)).toEqual(0.1);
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
