import RowLabel from "@/lichess/components/RowLabel.jsx";
import { assignSpots, BLANK_VALUE_WIDTH, blankText, GAP, mergeIntoBar, VIEW_HEIGHT } from "@/lichess/tiles.js";
import { t, tCount } from "@/shared/i18n.js";
import { regularOpenings, RESULTS } from "@/shared/summary.js";

const MAX_OPENINGS = 4;
const NAME_HEIGHT = 17;
const VARIATIONS_HEIGHT = 13;
const VARIATIONS_TOP = 15;
const OPENING_BAR_HEIGHT = 9;
const SMALLEST_GAP = 5;
const LARGEST_GAP = 9;
const BLANK_OPENINGS = [
  { name: 112, variations: [70, 58] },
  { name: 96, variations: [104] },
  { name: 104, variations: [] },
  { name: 124, variations: [] },
];
const BLANK_OTHERS = { name: 108, variations: [] };

function layOut(summary, width) {
  const openings = regularOpenings(summary).slice(0, MAX_OPENINGS);
  const rows = stack(openings, sumUpOthers(summary, openings));
  const spots = { win: [], draw: [], lose: [] };
  for (const row of rows) {
    for (const { result, ...bar } of splitIntoBars(row, width)) {
      spots[result].push(...mergeIntoBar(row[result], { ...bar, y: row.barTop, height: OPENING_BAR_HEIGHT }));
    }
  }
  return { rows, tiles: assignSpots(summary, spots), reveal: "bars" };
}

function outline(width) {
  const rows = stack(BLANK_OPENINGS, BLANK_OTHERS);
  return {
    tiles: [],
    tracks: rows.map(({ barTop }) => ({ x: 0, y: barTop, width, height: OPENING_BAR_HEIGHT })),
    blanks: rows.flatMap(({ name, variations, top }) => [
      blankText(0, top, name),
      blankText(width - BLANK_VALUE_WIDTH, top, BLANK_VALUE_WIDTH),
      ...variations.map((variation, i) =>
        blankText(i * (variations[0] + LARGEST_GAP), top + VARIATIONS_TOP - 1, variation),
      ),
    ]),
  };
}

function stack(openings, others) {
  const gapFor = (rows) =>
    Math.floor((VIEW_HEIGHT - rows.reduce((sum, row) => sum + heightOf(row), 0)) / Math.max(1, rows.length - 1));
  const everything = others ? [...openings, others] : openings;
  const rows = gapFor(everything) >= SMALLEST_GAP ? everything : openings;
  const gap = Math.min(LARGEST_GAP, gapFor(rows));

  let top = 0;
  return rows.map((row) => {
    const placed = { ...row, top, barTop: top + heightOf(row) - OPENING_BAR_HEIGHT };
    top += heightOf(row) + gap;
    return placed;
  });
}

const heightOf = ({ variations }) => NAME_HEIGHT + (variations.length > 0 ? VARIATIONS_HEIGHT : 0) + OPENING_BAR_HEIGHT;

function sumUpOthers({ openings }, shown) {
  const rest = openings.filter((opening) => !shown.includes(opening));
  if (!rest.length) {
    return null;
  }
  const total = (key) => rest.reduce((sum, opening) => sum + opening[key], 0);
  return {
    name: tCount("otherOpenings", rest.length),
    games: total("games"),
    win: total("win"),
    draw: total("draw"),
    lose: total("lose"),
    variations: [],
  };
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

function Labels({ layout: { rows } }) {
  return rows.map(({ name, variations, win, games, top }) => (
    <RowLabel
      key={name}
      top={top}
      label={name}
      value={`${win}/${games}`}
      valueLabel={tCount("wonOf", win, games)}
      variations={variations}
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
