import { findInsights } from "@/shared/insights.js";
import { summarise } from "@/shared/summary.js";
import { createAnalytics, createMoves, createOpening } from "../../analytics.js";

const insightsFor = (analytics, gameType = "blitz") => findInsights(summarise(createAnalytics(analytics)), gameType);

test("finds nothing with fewer than ten games", () => {
  const insights = insightsFor({ openings: [createOpening("Italian Game", { win: 9 })] });

  expect(Object.values(insights)).toEqual([null, null, null, null, null]);
});

describe("form", () => {
  test.each([
    [{ currentWinningStreak: 0, currentLosingStreak: 4, tilt: true }, "On tilt", "lost the last 4"],
    [{ currentWinningStreak: 0, currentLosingStreak: 2 }, "Out of form", "lost the last 2"],
    [{ currentWinningStreak: 3, currentLosingStreak: 0 }, "In form", "won the last 3"],
  ])("describes %o", (performance, text, detail) => {
    expect(insightsFor({ performance }).form).toMatchObject({ text, detail });
  });

  test.each([
    [{ currentWinningStreak: 2, currentLosingStreak: 0 }],
    [{ currentWinningStreak: 0, currentLosingStreak: 1 }],
    [{ currentWinningStreak: null, currentLosingStreak: null }],
  ])("says nothing about %o", (performance) => {
    expect(insightsFor({ performance }).form).toBeNull();
  });
});

describe("results", () => {
  test.each([
    [1390, "Playing at their best", "best ever 1400"],
    [1340, "Close to their best", "60 below peak"],
    [1200, "Well below their best", "200 below peak"],
  ])("compares a rating of %i with the peak", (currentRating, text, detail) => {
    expect(insightsFor({ performance: { currentRating, highestRating: 1400 } }).results).toMatchObject({
      text,
      detail,
    });
  });

  test.each([
    [{ win: 10, draw: 1, lose: 9 }, "Rarely draws", "1 of 20 games"],
    [{ win: 8, draw: 5, lose: 7 }, "Often draws", "5 of 20 games"],
  ])("describes draws when there is no rating", (totals, text, detail) => {
    const { results } = insightsFor({
      openings: [createOpening("Italian Game", totals)],
      performance: { currentRating: null, highestRating: null },
    });

    expect(results).toMatchObject({ text, detail });
  });
});

describe("openings", () => {
  test("points out a strong opening", () => {
    const { openings } = insightsFor({
      openings: [
        createOpening("Queens Pawn Opening Accelerated London System", { win: 9, lose: 1 }),
        createOpening("Scotch Game", { win: 5, lose: 10 }),
      ],
    });

    expect(openings).toEqual({ tone: "up", text: "Strong: Accelerated London System", detail: "won 9 of 10" });
  });

  test("points out a weak opening when none is strong", () => {
    const { openings } = insightsFor({
      openings: [createOpening("Scotch Game", { win: 20, lose: 10 }), createOpening("Pirc Defense", { lose: 5 })],
    });

    expect(openings).toEqual({ tone: "down", text: "Weak: Pirc Defense", detail: "won 0 of 5" });
  });

  test("doesn't call an opening weak when the opponent still mostly wins with it", () => {
    const { openings } = insightsFor({
      openings: [createOpening("Scotch Game", { win: 30 }), createOpening("Pirc Defense", { win: 4, lose: 1 })],
    });

    expect(openings.text).toEqual("Scotch Game");
  });

  test("doesn't call an opening strong when the opponent still mostly loses with it", () => {
    const { openings } = insightsFor({
      openings: [createOpening("Scotch Game", { lose: 30 }), createOpening("Pirc Defense", { win: 2, lose: 3 })],
    });

    expect(openings.text).toEqual("Scotch Game");
  });

  test("names the most common opening when results are even", () => {
    const { openings } = insightsFor({ openings: [createOpening("Scotch Game", { win: 10, lose: 10 })] });

    expect(openings).toEqual({ tone: "note", text: "Scotch Game", detail: "in 20 of 20 games" });
  });

  test("ignores openings with too few games to judge", () => {
    const openings = ["Scotch Game", "Pirc Defense", "Ruy Lopez"].map((name) => createOpening(name, { win: 4 }));

    expect(insightsFor({ openings }).openings).toBeNull();
  });
});

describe("endings", () => {
  test.each([
    [{ mateRate: 0.1, resignRate: 0.5, outOfTimeRate: 0.4 }, "Can be beaten on time", "40% of losses"],
    [{ mateRate: 0.3, resignRate: 0.65, outOfTimeRate: 0.05 }, "Resigns most lost games", "65% of losses"],
    [{ mateRate: 0.55, resignRate: 0.4, outOfTimeRate: 0.05 }, "Often plays on until mate", "55% of losses"],
  ])("describes losses that end like %o", (lose, text, detail) => {
    expect(insightsFor({ lose }).endings).toMatchObject({ text, detail });
  });

  test.each([
    ["ultraBullet", 0.75, 0.85],
    ["bullet", 0.5, 0.65],
    ["blitz", 0.2, 0.35],
    ["rapid", 0.05, 0.2],
    ["classical", 0.05, 0.2],
  ])("only says they can be beaten on time in %s when it's more than usual", (gameType, usual, unusual) => {
    const endingsFor = (outOfTimeRate) =>
      insightsFor({ lose: { mateRate: 0, resignRate: 0, outOfTimeRate } }, gameType).endings;

    expect(endingsFor(usual)).toBeNull();
    expect(endingsFor(unusual)).toMatchObject({ text: "Can be beaten on time" });
  });

  test("says nothing with too few losses", () => {
    expect(insightsFor({ openings: [createOpening("Italian Game", { win: 20, lose: 5 })] }).endings).toBeNull();
  });
});

describe("clock", () => {
  test("finds when the opponent is slowest", () => {
    const quick = createMoves({ start: 300, taken: 1, moves: 60 });
    const slow = Array.from({ length: 20 }, () => [200, 8]);

    expect(insightsFor({ moveTimes: [[...quick, ...slow]] }).clock).toEqual({
      tone: "note",
      text: "Slowest from 3:30 to 3:00",
      detail: "8s a move",
    });
  });

  test("says nothing when every part of the clock has too few moves", () => {
    expect(insightsFor({ moveTimes: [createMoves({ start: 300, taken: 20, moves: 14 })] }).clock).toBeNull();
  });
});
