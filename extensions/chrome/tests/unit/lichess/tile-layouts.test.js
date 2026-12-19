import {
  isSlim,
  layOutClock,
  layOutEndings,
  layOutKnight,
  layOutOpenings,
  layOutPreview,
  layOutResults,
  VIEW_HEIGHT,
} from "@/lichess/tile-layouts.js";
import { summarise } from "@/shared/summary.js";
import { createAnalytics, createOpening } from "../analytics.js";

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

const placed = (layout) => layout.tiles.filter(Boolean);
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
  const tiles = placed(layout);
  expect(layout.tiles).toHaveLength(64);
  expect(findOverlap(tiles)).toEqual([]);
  for (const tile of tiles) {
    expect(tile.x).toBeGreaterThanOrEqual(-0.01);
    expect(tile.y).toBeGreaterThanOrEqual(0);
    expect(tile.x + tile.width).toBeLessThanOrEqual(width + 0.01);
    expect(tile.y + tile.height).toBeLessThanOrEqual(height + 0.01);
  }
}

describe.each(WIDTHS)("at %ipx wide", (width) => {
  test.each([
    ["results", layOutResults],
    ["openings", layOutOpenings],
    ["endings", layOutEndings],
  ])("places every game once in the %s", (_, layOut) => {
    const layout = layOut(variedGames, width);

    expectTidy(layout, width);
    expect(tones(layout)).toEqual({ win: 32, draw: 4, lose: 23 });
  });

  test("fits a full board of games with the same opening and ending", () => {
    for (const layOut of [layOutOpenings, layOutEndings]) {
      const layout = layOut(oneOpeningOnly, width);

      expectTidy(layout, width);
      expect(tones(layout)).toEqual({ win: 64 });
    }
  });

  test("fits the clock, the knight and the preview", () => {
    expectTidy(layOutClock(variedGames, width), width);
    expectTidy(layOutKnight(width), width);
    expectTidy(layOutPreview(width, 100), width, 180);
  });
});

test("collects openings beyond the fourth in one row", () => {
  const { rows } = layOutOpenings(variedGames, 319);

  expect(rows.map(({ label, games }) => [label, games])).toEqual([
    ["Italian Game", 14],
    ["Scotch Game", 10],
    ["Ruy Lopez", 6],
    ["Vienna Game", 5],
    ["6 other openings", 24],
  ]);
});

test("lists endings in rows when there is no room to mirror them", () => {
  expect(isSlim(198)).toEqual(true);
  expect(layOutEndings(variedGames, 198).rows.map(({ label }) => label)).toEqual([
    "Checkmate",
    "Resignation",
    "On time",
    "Drawn and other",
  ]);
  expect(layOutEndings(variedGames, 319).mirrored.endings).toHaveLength(3);
});

test("fills the board from the top left corner with wins, then draws, then losses", () => {
  const { board, tiles } = layOutResults(variedGames, 319);

  expect(tiles[0]).toMatchObject({ x: 0, y: board.top, tone: "win" });
  expect(tiles[31]).toMatchObject({ x: 7 * board.square, y: board.top + 3 * board.square, tone: "win" });
  expect(tiles[32]).toMatchObject({ x: 0, y: board.top + 4 * board.square, tone: "draw" });
  expect(tiles[36]).toMatchObject({ x: 4 * board.square, y: board.top + 4 * board.square, tone: "lose" });
});
