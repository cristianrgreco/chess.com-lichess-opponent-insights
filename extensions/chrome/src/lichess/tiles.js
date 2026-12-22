import { locale, t, tCount } from "@/shared/i18n.js";
import { CLOCK_COLUMNS, CLOCK_SHADES, ENDING_NAMES, pairEndings, regularOpenings, RESULTS } from "@/shared/summary.js";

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
const GAP = 2;
const BAR_HEIGHT = 11;
const SHORTEST_BAR = 3;

const MAX_OPENINGS = 4;
const OPENING_ROW_HEIGHT = 35.5;
const LABEL_HEIGHT = 18;

const ENDINGS_HEIGHT = 144;
const ENDING_LABEL_WIDTH = 92;
const ENDING_RATE_WIDTH = 36;
const SLIM_ENDINGS_GAP = 8;
export const DRAWS_SQUARE = { x: 0, y: ENDINGS_HEIGHT + 11, width: 10, height: 10 };

const CLOCK_TOP = 34;
const CLOCK_HEIGHT = 123;
const CLOCK_GAP = 3;
export const CLOCK_AXIS_TOP = VIEW_HEIGHT - 13;

const BLANK_HEIGHT = 9;
const BLANK_INSET = 3;
const BLANK_OPENING_WIDTHS = [112, 96, 104, 124, 108];
const BLANK_VALUE_WIDTH = 24;
const BLANK_RATES_WIDTH = 56;
const BLANK_DRAWS_WIDTH = 44;
const BLANK_CLOCK_START_WIDTH = 46;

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

const times = (length, create) => Array.from({ length }, (_, i) => create(i));
const toTiles = (tiles) => times(TILES, (i) => tiles[i] ?? null);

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

export function layOutResults(summary, width) {
  const board = boardFrame(width);
  return {
    board,
    tiles: toTiles(summary.results.map((tone, i) => ({ ...squareOnBoard(board, i), tone }))),
    reveal: "squares",
  };
}

export function outlineResults(width) {
  return { board: boardFrame(width), tiles: [] };
}

export function layOutOpenings(summary, width) {
  const rows = listOpeningRows(summary).map((row, i) => ({ ...row, top: openingTop(i) }));
  const spots = { win: [], draw: [], lose: [] };
  for (const row of rows) {
    for (const { result, ...bar } of splitIntoBars(row, width)) {
      spots[result].push(...mergeIntoBar(row[result], { ...bar, y: row.top + LABEL_HEIGHT }));
    }
  }
  return { rows, tiles: assignSpots(summary, spots), reveal: "bars" };
}

export function outlineOpenings(width) {
  const tops = BLANK_OPENING_WIDTHS.map((_, i) => openingTop(i));
  return {
    tiles: [],
    tracks: tops.map((top) => ({ x: 0, y: top + LABEL_HEIGHT, width, height: BAR_HEIGHT })),
    blanks: tops.flatMap((top, i) => [
      blankText(0, top, BLANK_OPENING_WIDTHS[i]),
      blankText(width - BLANK_VALUE_WIDTH, top, BLANK_VALUE_WIDTH),
    ]),
  };
}

export function layOutEndings(summary, width) {
  const { endings, trackWidth, winsRight, lossesLeft, ...frame } = frameEndings(pairEndings(summary), width);
  const barWidth = ({ rate }) => Math.max(SHORTEST_BAR, Math.round(rate * trackWidth));
  const spots = {
    win: endings.flatMap(({ won, barTop }) =>
      mergeIntoBar(won.count, { x: winsRight - barWidth(won), y: barTop, width: barWidth(won) }),
    ),
    draw: mergeIntoBar(summary.draw, DRAWS_SQUARE),
    lose: endings.flatMap(({ lost, barTop }) =>
      mergeIntoBar(lost.count, { x: lossesLeft, y: barTop, width: barWidth(lost) }),
    ),
  };

  return { ...frame, endings, tiles: assignSpots(summary, spots), reveal: "endings" };
}

export function outlineEndings(width) {
  const frame = frameEndings(ENDING_NAMES, width);
  const drawsTop = DRAWS_SQUARE.y - 2;
  return {
    ...frame,
    tiles: [],
    blanks: [
      ...frame.endings.flatMap(({ top, barTop }) =>
        isSlim(width)
          ? [blankText(width - BLANK_RATES_WIDTH, top, BLANK_RATES_WIDTH)]
          : [0, width - BLANK_VALUE_WIDTH].map((x) => blankText(x, barTop - 2, BLANK_VALUE_WIDTH)),
      ),
      DRAWS_SQUARE,
      blankText(DRAWS_SQUARE.width + 7, drawsTop, BLANK_DRAWS_WIDTH),
    ],
  };
}

function frameEndings(pairs, width) {
  const rowHeight = ENDINGS_HEIGHT / pairs.length;
  const slim = isSlim(width);
  const rateWidth = slim ? 0 : ENDING_RATE_WIDTH;
  const trackWidth = Math.floor((width - (slim ? SLIM_ENDINGS_GAP : ENDING_LABEL_WIDTH)) / 2 - rateWidth);
  const barOffset = slim ? LABEL_HEIGHT : Math.round((rowHeight - BAR_HEIGHT) / 2);
  const winsRight = rateWidth + trackWidth;
  const lossesLeft = width - winsRight;
  const endings = pairs.map((ending, i) => ({ ...ending, top: i * rowHeight, barTop: i * rowHeight + barOffset }));
  return {
    endings,
    trackWidth,
    winsRight,
    lossesLeft,
    rateWidth,
    labelLeft: winsRight,
    labelWidth: lossesLeft - winsRight,
    tracks: endings.flatMap(({ barTop }) =>
      [rateWidth, lossesLeft].map((x) => ({ x, y: barTop, width: trackWidth, height: BAR_HEIGHT })),
    ),
  };
}

export function layOutClock({ clock }, width) {
  const columns = clock.columns.map(({ height, shade }, i) => ({
    ...clockColumn(i, height, width),
    tone: "shade",
    shade,
  }));
  const slowest = clock.columns.findIndex(({ isSlowest }) => isSlowest);
  const tilesBefore = (i) => Math.floor((i * TILES) / CLOCK_COLUMNS);
  return {
    slowest: { ...clock.columns[slowest], middle: columns[slowest].x + columns[slowest].width / 2 },
    tiles: columns.flatMap((column, i) => mergeIntoBar(tilesBefore(i + 1) - tilesBefore(i), column)),
    reveal: "columns",
  };
}

export function outlineClock(width) {
  return {
    tiles: [],
    tracks: times(CLOCK_COLUMNS, (i) => clockColumn(i, 0.5, width)),
    blanks: [blankText(0, CLOCK_AXIS_TOP - 1, BLANK_CLOCK_START_WIDTH)],
  };
}

function clockColumn(i, share, width) {
  const step = (width + CLOCK_GAP) / CLOCK_COLUMNS;
  const height = Math.max(SHORTEST_BAR, Math.round(share * CLOCK_HEIGHT));
  return { x: i * step, y: CLOCK_TOP + CLOCK_HEIGHT - height, width: step - CLOCK_GAP, height };
}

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

function assignSpots(summary, spots) {
  const next = { win: 0, draw: 0, lose: 0 };
  return toTiles(summary.results.map((tone) => ({ ...spots[tone][next[tone]++], tone })));
}

function listOpeningRows(summary) {
  const top = regularOpenings(summary).slice(0, MAX_OPENINGS);
  const rest = summary.openings.filter((opening) => !top.includes(opening));
  if (!rest.length) {
    return top;
  }
  const total = (key) => rest.reduce((sum, opening) => sum + opening[key], 0);
  const others = {
    label: tCount("otherOpenings", rest.length),
    games: total("games"),
    win: total("win"),
    draw: total("draw"),
    lose: total("lose"),
    accuracy: null,
  };
  return [...top, others];
}

function splitIntoBars(row, width) {
  const shown = RESULTS.filter((result) => row[result] > 0);
  const free = width - GAP * (shown.length - 1);
  let games = 0;
  return shown.map((result, i) => {
    const start = Math.round((free * games) / row.games);
    games += row[result];
    return { result, x: start + i * GAP, width: Math.round((free * games) / row.games) - start };
  });
}

const openingTop = (i) => Math.round(i * OPENING_ROW_HEIGHT);

const blankText = (x, top, width) => ({ x, y: top + BLANK_INSET, width, height: BLANK_HEIGHT });

const mergeIntoBar = (count, bar) => times(count, (i) => ({ height: BAR_HEIGHT, ...bar, bar: true, merged: i > 0 }));
