import { KNIGHT_SQUARES } from "@/shared/knight.js";
import { percent } from "@/shared/format.js";
import { locale, t, tCount } from "@/shared/i18n.js";
import { CLOCK_COLUMNS, regularOpenings, RESULTS, THINKING_BANDS } from "@/shared/summary.js";

export const TILES = 64;
export const VIEW_HEIGHT = 176;

const SLIM_WIDTH = 280;
const SLIM_SQUARE = 12;
const SLIM_GAP = 12;
const RESULTS_GAP = 16;
const RESULTS_TEXT_WIDTHS = {
  en: { slim: 86, wide: 116 },
  ru: { slim: 102, wide: 140 },
};
const RESULTS_TEXT_WIDTH = RESULTS_TEXT_WIDTHS[locale];
const DOT = 11;
const DOT_STEP = 13;
const GAP = 2;

export const ROW_HEIGHT = 35.5;
const MAX_OPENINGS = 4;

const ENDING_STACK_HEIGHT = 3;
const ENDING_ROW_HEIGHT = 47;
const ENDING_LABEL_WIDTH = 92;
const ENDING_RATE_WIDTH = 36;

const CLOCK_TOP = 17;
const CLOCK_AXIS_HEIGHT = 15;

const PREVIEW_STEP = 15;
const PREVIEW_ROWS = 4;
const PREVIEW_PICTURES = [
  { label: t("results"), rows: ["llll", "lldw", "wwww", "wwww"] },
  { label: t("openings"), rows: ["wwwl", "wwl", "wl", "wl"] },
  { label: t("endings"), rows: ["ww.l.", "ww.ll", ".w.l.", "w..ll"] },
  { label: t("clock"), rows: ["1331", "2421", "3442", "4224"] },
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
  return { x: (i % 8) * square, y: top + (7 - Math.floor(i / 8)) * square, width: square, height: square };
}

export function layOutResults(summary, width) {
  const board = boardFrame(width);
  const results = listResults(summary);
  return { board, tiles: toTiles(results.map((tone, i) => ({ ...squareOnBoard(board, i), tone }))) };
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
  const rows = listOpeningRows(summary);
  return { rows, tiles: layOutRows(summary, rows, width) };
}

export function layOutEndings(summary, width) {
  return isSlim(width) ? layOutSlimEndings(summary, width) : layOutMirroredEndings(summary, width);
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
  const tiles = PREVIEW_PICTURES.flatMap(({ rows }, picture) => {
    const pictureWidth = Math.max(...rows.map((row) => row.length)) * step - GAP;
    const left = picture * column + (column - pictureWidth) / 2;
    return rows.flatMap((row, y) =>
      Array.from(row).flatMap((cell, x) =>
        cell === "."
          ? []
          : [
              {
                x: left + x * step,
                y: top + y * step,
                width: step - GAP,
                height: step - GAP,
                tone: PICTURE_TONES[cell] ?? "shade",
                shade: PICTURE_TONES[cell] ? undefined : Number(cell) / 4,
              },
            ],
      ),
    );
  });
  return {
    labels: PREVIEW_PICTURES.map(({ label }) => label),
    labelsTop: top + PREVIEW_ROWS * step + 4,
    tiles: toTiles(tiles),
  };
}

function listResults(summary) {
  return RESULTS.flatMap((result) => times(summary[result], () => result));
}

function assignSpots(summary, spots) {
  const next = { win: 0, draw: 0, lose: 0 };
  return toTiles(listResults(summary).map((tone) => ({ ...spots[tone][next[tone]++], tone })));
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

function layOutRows(summary, rows, width) {
  const spots = { win: [], draw: [], lose: [] };
  rows.forEach((row, r) => {
    const results = RESULTS.flatMap((result) => times(row[result], () => result));
    const step = Math.min(DOT_STEP, width / Math.max(1, results.length));
    results.forEach((result, i) =>
      spots[result].push({ x: i * step, y: r * ROW_HEIGHT + 18, width: Math.max(1, step - GAP), height: DOT }),
    );
  });
  return assignSpots(summary, spots);
}

function pairEndings({ wins, losses }) {
  return wins.map((won, i) => ({ key: won.key, label: won.label, won, lost: losses[i] }));
}

function layOutSlimEndings(summary, width) {
  const [other, ...known] = pairEndings(summary).toReversed();
  const rows = [
    ...known.toReversed().map(({ label, won, lost }) => ({
      label,
      detail: `${percent(won.rate)} / ${percent(lost.rate)}`,
      win: won.count,
      draw: 0,
      lose: lost.count,
    })),
    { label: t("drawnAndOther"), detail: "", win: other.won.count, draw: summary.draw, lose: other.lost.count },
  ];
  return { rows, tiles: layOutRows(summary, rows, width) };
}

function layOutMirroredEndings(summary, width) {
  const endings = pairEndings(summary);
  const other = endings.at(-1);
  const known = endings.slice(0, -1).map((ending, i) => ({ ...ending, top: i * ENDING_ROW_HEIGHT }));
  const side = (width - ENDING_LABEL_WIDTH) / 2 - ENDING_RATE_WIDTH;
  const labelLeft = ENDING_RATE_WIDTH + side;
  const footTop = known.length * ENDING_ROW_HEIGHT + 3;
  const foot = { y: footTop + 19, height: DOT };

  const stack = (count, top, columnToX) => {
    const step = Math.min(DOT_STEP, side / Math.max(1, Math.ceil(count / ENDING_STACK_HEIGHT)));
    return times(count, (i) => ({
      x: columnToX(Math.floor(i / ENDING_STACK_HEIGHT), step),
      y: top + (i % ENDING_STACK_HEIGHT) * DOT_STEP,
      width: Math.max(1, step - GAP),
      height: DOT,
    }));
  };
  const footCount = summary.draw + other.won.count + other.lost.count;
  const footStep = Math.min(DOT_STEP, (width - 10) / Math.max(1, footCount));
  const footWidth = Math.max(1, footStep - GAP);
  const othersLeft = width - (other.won.count + other.lost.count) * footStep + GAP;

  const spots = {
    win: [
      ...known.flatMap(({ won, top }) =>
        stack(won.count, top, (column, step) => labelLeft - (column + 1) * step + GAP),
      ),
      ...times(other.won.count, (i) => ({ ...foot, x: othersLeft + i * footStep, width: footWidth })),
    ],
    draw: times(summary.draw, (i) => ({ ...foot, x: i * footStep, width: footWidth })),
    lose: [
      ...known.flatMap(({ lost, top }) =>
        stack(lost.count, top, (column, step) => labelLeft + ENDING_LABEL_WIDTH + column * step),
      ),
      ...times(other.lost.count, (i) => ({
        ...foot,
        x: othersLeft + (other.won.count + i) * footStep,
        width: footWidth,
      })),
    ],
  };

  return {
    mirrored: {
      endings: known,
      labelLeft,
      labelWidth: ENDING_LABEL_WIDTH - GAP,
      rateWidth: ENDING_RATE_WIDTH,
      footTop,
      others: other.won.count + other.lost.count,
    },
    tiles: assignSpots(summary, spots),
  };
}
