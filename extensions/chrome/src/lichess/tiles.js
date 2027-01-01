import { locale } from "@/shared/i18n.js";

export const TILES = 64;
export const VIEW_HEIGHT = 176;

const SLIM_WIDTH = 280;
const LARGEST_SQUARE = VIEW_HEIGHT / 8;
const SMALLEST_SQUARE_BESIDE_THE_STREAK = 16;
const LARGEST_SQUARE_ABOVE_THE_STREAK = 18;
const SCORE_HEIGHT = 120;
const STREAK_HEIGHT = 27;
const NARROW_GAP = 12;
const RESULTS_GAP = 16;
const RESULTS_TEXT_WIDTHS = {
  en: { narrow: 86, wide: 116 },
  ru: { narrow: 110, wide: 146 },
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
  const square = squareBeside(RESULTS_TEXT_WIDTH.wide, width - RESULTS_GAP, LARGEST_SQUARE);
  if (square < SMALLEST_SQUARE_BESIDE_THE_STREAK) return boardAboveTheStreak(width);
  const size = square * 8;
  const top = (VIEW_HEIGHT - size) / 2;
  return { size, square, top, text: { left: size + RESULTS_GAP, top, height: size }, hasStreakBelow: false };
}

function boardAboveTheStreak(width) {
  const square = squareBeside(RESULTS_TEXT_WIDTH.narrow, width - NARROW_GAP, LARGEST_SQUARE_ABOVE_THE_STREAK);
  const size = square * 8;
  const height = Math.max(size, SCORE_HEIGHT);
  const top = Math.floor((VIEW_HEIGHT - height - STREAK_HEIGHT) / 2);
  const text = { left: size + NARROW_GAP, top, height };
  return { size, square, top: top + Math.floor((height - size) / 2), text, hasStreakBelow: true };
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
