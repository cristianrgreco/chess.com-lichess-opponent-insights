import ViewText from "@/lichess/components/ViewText.jsx";
import { blankText, mergeIntoBar, SHORTEST_BAR, TILES, VIEW_HEIGHT } from "@/lichess/tiles.js";
import { clockTime, secondsPerMove } from "@/shared/format.js";
import { t } from "@/shared/i18n.js";
import { CLOCK_COLUMNS, USUAL_CLOCK_HEIGHTS } from "@/shared/summary.js";

const CLOCK_TOP = 34;
const CLOCK_HEIGHT = 123;
const CLOCK_GAP = 3;
const CLOCK_AXIS_TOP = VIEW_HEIGHT - 13;
const BLANK_CLOCK_START_WIDTH = 46;
const SLOWEST_TOP = 19;
const SLOWEST_WIDTH = 44;

function layOut({ clock }, width) {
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

function outline(width) {
  return {
    tiles: [],
    tracks: USUAL_CLOCK_HEIGHTS.map((height, i) => clockColumn(i, height, width)),
    blanks: [blankText(0, CLOCK_AXIS_TOP - 1, BLANK_CLOCK_START_WIDTH)],
  };
}

function clockColumn(i, share, width) {
  const step = (width + CLOCK_GAP) / CLOCK_COLUMNS;
  const height = Math.max(SHORTEST_BAR, Math.round(share * CLOCK_HEIGHT));
  return { x: i * step, y: CLOCK_TOP + CLOCK_HEIGHT - height, width: step - CLOCK_GAP, height };
}

function OutlineLabels({ width }) {
  return (
    <>
      <ViewText left={0} top={0} width={width}>
        {t("timePerMove")}
      </ViewText>
      <ViewText left={width - 60} top={CLOCK_AXIS_TOP} width={60} align="right">
        0:00
      </ViewText>
    </>
  );
}

function Labels({ layout: { slowest }, summary: { clock }, width }) {
  const slowestLeft = Math.max(0, Math.min(width - SLOWEST_WIDTH, slowest.middle - SLOWEST_WIDTH / 2));
  return (
    <>
      <OutlineLabels width={width} />
      <ViewText left={slowestLeft} top={SLOWEST_TOP} width={SLOWEST_WIDTH} align="center" strong>
        {secondsPerMove(slowest.median)}
      </ViewText>
      <ViewText left={0} top={CLOCK_AXIS_TOP} width={width - 60}>
        {t("timeLeft", clockTime(clock.start))}
      </ViewText>
    </>
  );
}

export default {
  key: "CLOCK",
  label: t("clock"),
  insight: "clock",
  hasSomethingToShow: ({ games, clock }) => games > 0 && clock !== null,
  layOut,
  outline,
  Labels,
  OutlineLabels,
};
