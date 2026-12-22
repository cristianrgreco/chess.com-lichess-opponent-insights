import RowLabel from "@/lichess/components/RowLabel.jsx";
import {
  assignSpots,
  BAR_HEIGHT,
  BLANK_VALUE_WIDTH,
  blankText,
  GAP,
  isSlim,
  LABEL_HEIGHT,
  mergeIntoBar,
} from "@/lichess/tiles.js";
import { t, tCount } from "@/shared/i18n.js";
import { regularOpenings, RESULTS } from "@/shared/summary.js";

const MAX_OPENINGS = 4;
const OPENING_ROW_HEIGHT = 35.5;
const BLANK_OPENING_WIDTHS = [112, 96, 104, 124, 108];

function layOut(summary, width) {
  const rows = listOpeningRows(summary).map((row, i) => ({ ...row, top: openingTop(i) }));
  const spots = { win: [], draw: [], lose: [] };
  for (const row of rows) {
    for (const { result, ...bar } of splitIntoBars(row, width)) {
      spots[result].push(...mergeIntoBar(row[result], { ...bar, y: row.top + LABEL_HEIGHT }));
    }
  }
  return { rows, tiles: assignSpots(summary, spots), reveal: "bars" };
}

function outline(width) {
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

function Labels({ layout: { rows }, width }) {
  return rows.map(({ label, accuracy, win, games, top }) => (
    <RowLabel
      key={label}
      top={top}
      label={label}
      note={accuracy === null || isSlim(width) ? "" : t("accuracy", Math.round(accuracy))}
      value={`${win}/${games}`}
      valueLabel={tCount("wonOf", win, games)}
    />
  ));
}

export default {
  key: "OPENINGS",
  label: t("openings"),
  insight: "openings",
  hasSomethingToShow: ({ games }) => games > 0,
  layOut,
  outline,
  Labels,
  OutlineLabels: () => null,
};
