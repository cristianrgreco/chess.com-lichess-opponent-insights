import { GAP, toTiles } from "@/lichess/tiles.js";
import { t } from "@/shared/i18n.js";
import { CLOCK_SHADES } from "@/shared/summary.js";

const PREVIEW_STEP = 15;
const PREVIEW_ROWS = 4;
const PICTURE_TONES = { w: "win", d: "draw", l: "lose" };
const drawRows = (shapes, rows) =>
  rows.flatMap((row, y) =>
    Array.from(row.matchAll(shapes), ({ 0: cells, index: x }) => ({
      x,
      y,
      width: cells.length,
      height: 1,
      tone: PICTURE_TONES[cells[0]],
    })),
  );
const drawColumns = (heights) =>
  heights.map((height, x) => ({
    x,
    y: PREVIEW_ROWS - height,
    width: 1,
    height,
    tone: "shade",
    shade: height === PREVIEW_ROWS ? CLOCK_SHADES.slowest : CLOCK_SHADES.usual,
  }));
const SQUARES = /\w/g;
const BARS = /w+|l+/g;
const PREVIEW_PICTURES = [
  { label: t("results"), columns: 4, shapes: drawRows(SQUARES, ["wwww", "wwww", "wwdl", "llll"]) },
  { label: t("openings"), columns: 4, shapes: drawRows(BARS, ["wwwl", "wwll", "wlll", "wwwl"]) },
  { label: t("endings"), columns: 5, shapes: drawRows(BARS, ["ww.l.", "ww.ll", ".w.l.", ".w.ll"]) },
  { label: t("clock"), columns: 4, shapes: drawColumns([2, 4, 3, 1]) },
];

export function layOutPreview(width, top) {
  const column = width / PREVIEW_PICTURES.length;
  const step = Math.min(PREVIEW_STEP, (column - 4) / 5);
  const tiles = PREVIEW_PICTURES.flatMap(({ columns, shapes }, picture) => {
    const left = picture * column + (column - columns * step + GAP) / 2;
    return shapes.map(({ x, y, width: cellsWide, height: cellsHigh, ...shape }) => ({
      ...shape,
      x: left + x * step,
      y: top + y * step,
      width: cellsWide * step - GAP,
      height: cellsHigh * step - GAP,
      bar: cellsWide !== cellsHigh,
    }));
  });
  return {
    labels: PREVIEW_PICTURES.map(({ label }) => label),
    labelsTop: top + PREVIEW_ROWS * step + 4,
    tiles: toTiles(tiles),
  };
}
