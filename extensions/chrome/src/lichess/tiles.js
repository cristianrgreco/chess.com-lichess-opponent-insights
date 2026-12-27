import { locale } from "@/shared/i18n.js";

export const TILES = 64;
export const VIEW_HEIGHT = 176;

const SLIM_WIDTH = 280;
const SLIM_SQUARE = 12;
const SLIM_GAP = 12;
const RESULTS_GAP = 16;
const RESULTS_TEXT_WIDTHS = {
  en: { slim: 86, wide: 116 },
  ru: { slim: 110, wide: 146 },
};
const RESULTS_TEXT_WIDTH = RESULTS_TEXT_WIDTHS[locale];
export const GAP = 2;
export const BAR_HEIGHT = 11;
export const SHORTEST_BAR = 3;
export const LABEL_HEIGHT = 18;
const BLANK_HEIGHT = 9;
const BLANK_INSET = 3;
export const BLANK_VALUE_WIDTH = 24;

export const times = (length, create) => Array.from({ length }, (_, i) => create(i));
export const toTiles = (tiles) => times(TILES, (i) => tiles[i] ?? null);

export const isSlim = (width) => width < SLIM_WIDTH;

export function boardFrame(width) {
  if (isSlim(width)) {
    const square = squareBeside(RESULTS_TEXT_WIDTH.slim, width - SLIM_GAP, SLIM_SQUARE);
    return { size: square * 8, square, top: 0, textLeft: square * 8 + SLIM_GAP };
  }
  const square = squareBeside(RESULTS_TEXT_WIDTH.wide, width - RESULTS_GAP, VIEW_HEIGHT / 8);
  const size = square * 8;
  return { size, square, top: (VIEW_HEIGHT - size) / 2, textLeft: size + RESULTS_GAP };
}

function squareBeside(textWidth, width, largest) {
  return Math.max(0, Math.min(largest, Math.floor((width - textWidth) / 8)));
}

export function squareOnBoard({ square, top }, i) {
  return { x: (i % 8) * square, y: top + Math.floor(i / 8) * square, width: square, height: square };
}

export function assignSpots(summary, spots) {
  const next = { win: 0, draw: 0, lose: 0 };
  return toTiles(
    summary.results.map((tone) => {
      const spot = spots[tone][next[tone]++];
      return spot ? { ...spot, tone } : null;
    }),
  );
}

export const blankText = (x, top, width) => ({ x, y: top + BLANK_INSET, width, height: BLANK_HEIGHT });

export const mergeIntoBar = (count, bar) =>
  times(count, (i) => ({ height: BAR_HEIGHT, ...bar, bar: true, merged: i > 0 }));
