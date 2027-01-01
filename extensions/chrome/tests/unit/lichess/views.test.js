import { vi } from "vitest";
import { layOutPreview } from "@/lichess/preview-layout.js";
import { VIEW_HEIGHT } from "@/lichess/tiles.js";
import clock from "@/lichess/views/clock.jsx";
import endings from "@/lichess/views/endings.jsx";
import openings from "@/lichess/views/openings.jsx";
import results from "@/lichess/views/results.jsx";
import { summarise } from "@/shared/summary.js";
import { createAnalytics, createOpening } from "../../analytics.js";
import { createI18n, LANGUAGES } from "../../chrome-messages.js";

const WIDTHS = [198, 283, 319];
const RATES = { mateRate: 0.3, resignRate: 0.5, outOfTimeRate: 0.15 };

const variedGames = summarise(
  createAnalytics({
    openings: [
      createOpening("Italian Game", { win: 9, draw: 1, lose: 4 }),
      createOpening("Scotch Game", { win: 5, draw: 2, lose: 3 }),
      createOpening("Ruy Lopez", { win: 4, lose: 2 }),
      createOpening("Vienna Game", { win: 2, draw: 1, lose: 2 }),
      createOpening("Pirc Defense", { win: 2, lose: 2 }),
      ...["Alekhine", "Polish", "Owens", "Slav", "Dutch"].map((name) =>
        createOpening(`${name} Defense`, { win: 2, lose: 2 }),
      ),
    ],
    win: RATES,
    lose: RATES,
  }),
);
const oneOpeningOnly = summarise(
  createAnalytics({
    openings: [createOpening("Italian Game", { win: 64 })],
    win: { mateRate: 0, resignRate: 1, outOfTimeRate: 0 },
  }),
);

const manyVariations = summarise(
  createAnalytics({
    openings: [
      ...["Italian Game", "Scotch Game", "Ruy Lopez", "Vienna Game"].map((name) =>
        createOpening(name, { win: 6, draw: 1, lose: 5, variations: { "Classical Variation": 7 } }),
      ),
      createOpening("Pirc Defense", { win: 2, lose: 2 }),
    ],
    win: RATES,
    lose: RATES,
  }),
);

const placed = (layout) => layout.tiles.filter(Boolean);
const shown = (layout) => placed(layout).filter(({ merged }) => !merged);
const tones = (layout) =>
  placed(layout).reduce((counts, { tone }) => ({ ...counts, [tone]: (counts[tone] ?? 0) + 1 }), {});

function findOverlap(tiles) {
  const overlaps = (a, b) =>
    a.x < b.x + b.width - 0.01 &&
    b.x < a.x + a.width - 0.01 &&
    a.y < b.y + b.height - 0.01 &&
    b.y < a.y + a.height - 0.01;
  return tiles.flatMap((a, i) => tiles.slice(i + 1).filter((b) => overlaps(a, b)));
}

function expectTidy(layout, width, height = VIEW_HEIGHT) {
  expect(layout.tiles).toHaveLength(64);
  expect(findOverlap(shown(layout))).toEqual([]);
  for (const tile of placed(layout)) {
    expect(tile.x).toBeGreaterThanOrEqual(-0.01);
    expect(tile.y).toBeGreaterThanOrEqual(0);
    expect(tile.x + tile.width).toBeLessThanOrEqual(width + 0.01);
    expect(tile.y + tile.height).toBeLessThanOrEqual(height + 0.01);
  }
}

describe.each(WIDTHS)("at %ipx wide", (width) => {
  test.each([
    ["results", results.layOut],
    ["openings", openings.layOut],
    ["endings", endings.layOut],
  ])("places every game once in the %s", (_, layOut) => {
    const layout = layOut(variedGames, width);

    expectTidy(layout, width);
    expect(tones(layout)).toEqual({ win: 32, draw: 4, lose: 23 });
  });

  test("fits a full board of games with the same opening and ending", () => {
    for (const layOut of [openings.layOut, endings.layOut]) {
      const layout = layOut(oneOpeningOnly, width);

      expectTidy(layout, width);
      expect(tones(layout)).toEqual({ win: 64 });
    }
  });

  test("fits the clock and the preview", () => {
    expectTidy(clock.layOut(variedGames, width), width);
    expectTidy(layOutPreview(width, 100), width, 180);
  });
});

test("collects openings beyond the fourth in one row", () => {
  const { rows } = openings.layOut(variedGames, 319);

  expect(rows.map(({ name, games }) => [name, games])).toEqual([
    ["Italian Game", 14],
    ["Scotch Game", 10],
    ["Ruy Lopez", 6],
    ["Vienna Game", 5],
    ["6 other openings", 24],
  ]);
});

test("leaves out the other openings, and their games, when the variations need the room", () => {
  const layout = openings.layOut(manyVariations, 319);

  expectTidy(layout, 319);
  expect(layout.rows.map(({ name }) => name)).toEqual(["Italian Game", "Scotch Game", "Ruy Lopez", "Vienna Game"]);
  expect(tones(layout)).toEqual({ win: 24, draw: 4, lose: 20 });
});

test("gives an opening a line for its variations between its name and its bar", () => {
  const [withVariations] = openings.layOut(manyVariations, 319).rows;
  const [without] = openings.layOut(variedGames, 319).rows;

  expect(withVariations.barTop - withVariations.top).toEqual(without.barTop - without.top + 13);
});

test.each(WIDTHS)("draws every opening as a bar of the same width at %ipx wide", (width) => {
  const layout = openings.layOut(variedGames, width);

  for (const { barTop } of layout.rows) {
    const bars = shown(layout).filter(({ y }) => y === barTop);
    expect(Math.min(...bars.map(({ x }) => x))).toEqual(0);
    expect(Math.max(...bars.map((bar) => bar.x + bar.width))).toEqual(width);
  }
});

test("splits an opening's bar by its share of wins, draws and losses", () => {
  const summary = summarise(
    createAnalytics({ openings: [createOpening("Italian Game", { win: 5, draw: 3, lose: 2 })] }),
  );

  expect(shown(openings.layOut(summary, 204))).toEqual([
    expect.objectContaining({ tone: "win", x: 0, width: 100 }),
    expect.objectContaining({ tone: "draw", x: 102, width: 60 }),
    expect.objectContaining({ tone: "lose", x: 164, width: 40 }),
  ]);
});

test.each(WIDTHS)("draws endings as long as their share of the wins or losses at %ipx wide", (width) => {
  const layout = endings.layOut(variedGames, width);
  const trackWidth = layout.tracks[0].width;
  const lengths = (tone) =>
    shown(layout)
      .filter((tile) => tile.tone === tone)
      .map((tile) => Math.round((tile.width / trackWidth) * 20) / 20);

  expect(layout.endings.map(({ label }) => label)).toEqual(["Checkmate", "Resignation", "On time", "Other"]);
  expect(lengths("win")).toEqual([0.3, 0.5, 0.15, 0.05]);
  expect(lengths("lose")).toEqual([0.3, 0.5, 0.15, 0.05]);
  expect(shown(layout).filter(({ tone }) => tone === "draw")).toHaveLength(1);
});

test.each(WIDTHS)("draws a column for each part of the clock, all standing on one line, at %ipx wide", (width) => {
  const layout = clock.layOut(variedGames, width);
  const columns = shown(layout);

  expect(columns).toHaveLength(10);
  expect(new Set(columns.map((column) => column.y + column.height)).size).toEqual(1);
  expect(new Set(columns.map((column) => column.width)).size).toEqual(1);
  expect(columns.at(-1).x + columns.at(-1).width).toBeCloseTo(width);
});

test("leaves out other endings when there are none", () => {
  expect(endings.layOut(oneOpeningOnly, 319).endings.map(({ label }) => label)).toEqual([
    "Checkmate",
    "Resignation",
    "On time",
  ]);
});

test("fills the board from the top left corner with wins, then draws, then losses", () => {
  const { board, tiles } = results.layOut(variedGames, 319);

  expect(tiles[0]).toMatchObject({ x: 0, y: board.top, tone: "win" });
  expect(tiles[31]).toMatchObject({ x: 7 * board.square, y: board.top + 3 * board.square, tone: "win" });
  expect(tiles[32]).toMatchObject({ x: 0, y: board.top + 4 * board.square, tone: "draw" });
  expect(tiles[36]).toMatchObject({ x: 4 * board.square, y: board.top + 4 * board.square, tone: "lose" });
});

describe.each(WIDTHS)("the outline at %ipx wide", (width) => {
  const shapesOf = ({ tracks = [], blanks = [] }) => [...tracks, ...blanks];

  test.each([
    ["results", results.outline, 0],
    ["openings", openings.outline, 18],
    ["endings", endings.outline, width < 280 ? 14 : 18],
    ["clock", clock.outline, 11],
  ])("fits the %s without any game", (_, outline, shapes) => {
    const layout = outline(width);

    expect(layout.tiles).toEqual([]);
    expect(shapesOf(layout)).toHaveLength(shapes);
    expect(findOverlap(shapesOf(layout))).toEqual([]);
    for (const shape of shapesOf(layout)) {
      expect(shape.x).toBeGreaterThanOrEqual(0);
      expect(shape.x + shape.width).toBeLessThanOrEqual(width + 0.01);
      expect(shape.y + shape.height).toBeLessThanOrEqual(VIEW_HEIGHT);
    }
  });

  test("has the board where the games go", () => {
    expect(results.outline(width).board).toEqual(results.layOut(variedGames, width).board);
  });

  test("has a track where every bar goes, for an opponent with variations in their two main openings", () => {
    const usual = summarise(
      createAnalytics({
        openings: ["Italian Game", "Scotch Game", "Ruy Lopez", "Vienna Game", "Pirc Defense"].map((name, i) =>
          createOpening(name, { win: 9 - i, variations: i < 2 ? { "Classical Variation": 4 } : {} }),
        ),
      }),
    );
    const bars = shown(openings.layOut(usual, width));

    expect(openings.outline(width).tracks.map(({ y, height }) => [y, height])).toEqual(
      Array.from(new Set(bars.map(({ y }) => y)), (y) => [y, bars[0].height]),
    );
  });

  test("has the same endings and tracks as the insights", () => {
    const { tracks, endings: rows, labelLeft, labelWidth } = endings.layOut(variedGames, width);
    const outline = endings.outline(width);

    expect(outline).toMatchObject({ tracks, labelLeft, labelWidth });
    expect(outline.endings).toEqual(rows.map(({ key, label, top, barTop }) => ({ key, label, top, barTop })));
  });

  test("has a column for each part of the clock, shaped like a usual one", () => {
    const columns = shown(clock.layOut(variedGames, width));
    const { tracks } = clock.outline(width);

    expect(tracks.map((track) => [track.x, track.width, track.y + track.height])).toEqual(
      columns.map((column) => [column.x, column.width, column.y + column.height]),
    );

    const heights = tracks.map(({ height }) => height);
    const slowest = heights.indexOf(Math.max(...heights));
    expect(heights[slowest]).toBeLessThanOrEqual(Math.max(...columns.map(({ height }) => height)));
    expect(heights.slice(0, slowest + 1)).toEqual(heights.slice(0, slowest + 1).toSorted((a, b) => a - b));
    expect(heights.slice(slowest)).toEqual(heights.slice(slowest).toSorted((a, b) => b - a));
    expect(slowest).toBeGreaterThan(0);
    expect(slowest).toBeLessThan(tracks.length / 3);
  });
});

describe.each(LANGUAGES)("in %s", (language) => {
  const EVERY_WIDTH = Array.from({ length: 139 }, (_, i) => 188 + i);

  async function frameBoards() {
    vi.resetModules();
    vi.stubGlobal("chrome", { i18n: createI18n(language) });
    const { boardFrame } = await import("@/lichess/tiles.js");
    return EVERY_WIDTH.map((width) => ({ width, ...boardFrame(width) }));
  }

  test("has room for the score beside the board in every column", async () => {
    const narrowest = { en: [86, 116], ru: [110, 146] }[language];

    for (const { width, size, text, hasStreakBelow } of await frameBoards()) {
      expect(text.left).toBeGreaterThan(size);
      expect(width - text.left).toBeGreaterThanOrEqual(narrowest[hasStreakBelow ? 0 : 1]);
    }
  });

  test("keeps the board, the score and the streak inside the view", async () => {
    const STREAK_HEIGHT = 27;

    for (const { size, top, text, hasStreakBelow } of await frameBoards()) {
      const score = hasStreakBelow ? text : { top, height: size };
      expect(Math.min(top, score.top)).toBeGreaterThanOrEqual(0);
      expect(Math.max(top + size, score.top + score.height)).toBeLessThanOrEqual(
        VIEW_HEIGHT - (hasStreakBelow ? STREAK_HEIGHT : 0),
      );
    }
  });

  test("never has a smaller board in a wider column, or the streak under it again", async () => {
    const frames = await frameBoards();

    expect(frames.map(({ size }) => size)).toEqual(frames.map(({ size }) => size).toSorted((a, b) => a - b));
    expect(frames.findLastIndex(({ hasStreakBelow }) => hasStreakBelow)).toBeLessThan(
      frames.findIndex(({ hasStreakBelow }) => !hasStreakBelow),
    );
  });
});
