import { KNIGHT_SQUARES } from "@/shared/knight.js";
import { locale, t, tCount } from "@/shared/i18n.js";
import { CLOCK_COLUMNS, pairEndings, regularOpenings, RESULTS, THINKING_BANDS } from "@/shared/summary.js";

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

const CLOCK_TOP = 17;
const CLOCK_AXIS_HEIGHT = 15;

const PREVIEW_STEP = 15;
const PREVIEW_ROWS = 4;
const SQUARES = /\w/g;
const BARS = /w+|l+/g;
const PREVIEW_PICTURES = [
  { label: t("results"), shapes: SQUARES, rows: ["wwww", "wwww", "wwdl", "llll"] },
  { label: t("openings"), shapes: BARS, rows: ["wwwl", "wwll", "wlll", "wwwl"] },
  { label: t("endings"), shapes: BARS, rows: ["ww.l.", "ww.ll", ".w.l.", ".w.ll"] },
  { label: t("clock"), shapes: SQUARES, rows: ["1331", "2421", "3442", "4224"] },
];
const PICTURE_TONES = { w: "win", d: "draw", l: "lose" };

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
  return { board, tiles: toTiles(summary.results.map((tone, i) => ({ ...squareOnBoard(board, i), tone }))) };
}

export function layOutKnight(width) {
  const board = boardFrame(width);
  const inset = 0.75;
  return {
    board,
    tiles: KNIGHT_SQUARES.map((filled, i) => {
      const square = squareOnBoard(board, i);
      return filled
        ? {
            x: square.x + inset,
            y: square.y + inset,
            width: square.width - 2 * inset,
            height: square.height - 2 * inset,
            tone: "knight",
          }
        : null;
    }),
  };
}

export function layOutOpenings(summary, width) {
  const rows = listOpeningRows(summary).map((row, i) => ({ ...row, top: Math.round(i * OPENING_ROW_HEIGHT) }));
  const spots = { win: [], draw: [], lose: [] };
  for (const row of rows) {
    for (const { result, ...bar } of splitIntoBars(row, width)) {
      spots[result].push(...mergeIntoBar(row[result], { ...bar, y: row.top + LABEL_HEIGHT }));
    }
  }
  return { rows, tiles: assignSpots(summary, spots) };
}

export function layOutEndings(summary, width) {
  const pairs = pairEndings(summary);
  const rowHeight = ENDINGS_HEIGHT / pairs.length;
  const slim = isSlim(width);
  const rateWidth = slim ? 0 : ENDING_RATE_WIDTH;
  const trackWidth = Math.floor((width - (slim ? SLIM_ENDINGS_GAP : ENDING_LABEL_WIDTH)) / 2 - rateWidth);
  const barOffset = slim ? LABEL_HEIGHT : Math.round((rowHeight - BAR_HEIGHT) / 2);
  const winsRight = rateWidth + trackWidth;
  const lossesLeft = width - winsRight;

  const endings = pairs.map((ending, i) => ({ ...ending, top: i * rowHeight, barTop: i * rowHeight + barOffset }));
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

  return {
    endings,
    rateWidth,
    labelLeft: winsRight,
    labelWidth: lossesLeft - winsRight,
    tracks: endings.flatMap(({ barTop }) =>
      [rateWidth, lossesLeft].map((x) => ({ x, y: barTop, width: trackWidth, height: BAR_HEIGHT })),
    ),
    tiles: assignSpots(summary, spots),
  };
}

export function layOutClock({ clock }, width) {
  const labelWidth = isSlim(width) ? 60 : 68;
  const column = (width - labelWidth + GAP) / CLOCK_COLUMNS;
  const row = (VIEW_HEIGHT - CLOCK_TOP - CLOCK_AXIS_HEIGHT) / THINKING_BANDS.length;
  const tiles = THINKING_BANDS.flatMap((_, band) =>
    clock.columns.map(({ bands }, i) => ({
      x: labelWidth + i * column,
      y: CLOCK_TOP + band * row,
      width: column - GAP,
      height: row - GAP,
      tone: "shade",
      shade: bands[band].shade,
    })),
  );
  return {
    labelWidth,
    bands: THINKING_BANDS.map((band, i) => ({ ...band, top: CLOCK_TOP + i * row, height: row - GAP })),
    tiles: toTiles(tiles),
  };
}

export function layOutPreview(width, top) {
  const column = width / PREVIEW_PICTURES.length;
  const step = Math.min(PREVIEW_STEP, (column - 4) / 5);
  const tiles = PREVIEW_PICTURES.flatMap(({ shapes, rows }, picture) => {
    const pictureWidth = Math.max(...rows.map((row) => row.length)) * step - GAP;
    const left = picture * column + (column - pictureWidth) / 2;
    return rows.flatMap((row, y) =>
      Array.from(row.matchAll(shapes), ({ 0: cells, index: x }) => ({
        x: left + x * step,
        y: top + y * step,
        width: cells.length * step - GAP,
        height: step - GAP,
        bar: shapes === BARS,
        tone: PICTURE_TONES[cells[0]] ?? "shade",
        shade: PICTURE_TONES[cells[0]] ? undefined : Number(cells) / 4,
      })),
    );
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

const mergeIntoBar = (games, bar) => times(games, (i) => ({ height: BAR_HEIGHT, ...bar, bar: true, merged: i > 0 }));
