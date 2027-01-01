import RowLabel from "@/lichess/components/RowLabel.jsx";
import ViewText from "@/lichess/components/ViewText.jsx";
import {
  assignSpots,
  BAR_HEIGHT,
  BLANK_VALUE_WIDTH,
  blankText,
  isSlim,
  LABEL_HEIGHT,
  mergeIntoBar,
  SHORTEST_BAR,
} from "@/lichess/tiles.js";
import EndingsLegend from "@/shared/components/EndingsLegend.jsx";
import { percent } from "@/shared/format.js";
import { t, tCount } from "@/shared/i18n.js";
import { ENDING_NAMES, pairEndings } from "@/shared/summary.js";

const ENDINGS_HEIGHT = 144;
const ENDING_LABEL_WIDTH = 92;
const ENDING_RATE_WIDTH = 36;
const SLIM_ENDINGS_GAP = 8;
const DRAWS_SQUARE = { x: 0, y: ENDINGS_HEIGHT + 11, width: 10, height: 10 };
const LEGEND_WIDTH = 170;
const ROOM_FOR_THE_LEGEND = 224;
const BLANK_RATES_WIDTH = 56;
const BLANK_DRAWS_WIDTH = 44;

function layOut(summary, width) {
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

function outline(width) {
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

function OutlineLabels({ layout: { endings, labelLeft, labelWidth }, width }) {
  return (
    <>
      {endings.map(({ key, label, top, barTop }) =>
        isSlim(width) ? (
          <RowLabel key={key} top={top} label={label} />
        ) : (
          <ViewText key={key} left={labelLeft} top={barTop - 1} width={labelWidth} align="center">
            {label}
          </ViewText>
        ),
      )}
      <Legend width={width} />
    </>
  );
}

function Legend({ width }) {
  if (width < ROOM_FOR_THE_LEGEND) return null;
  return (
    <ViewText left={width - LEGEND_WIDTH} top={DRAWS_SQUARE.y - 2} width={LEGEND_WIDTH} align="right">
      <EndingsLegend />
    </ViewText>
  );
}

function Labels({ layout, summary: { win, draw, lose }, width }) {
  const { endings, rateWidth } = layout;
  const rateOfWins = ({ rate }) => (win ? percent(rate) : "–");
  const rateOfLosses = ({ rate }) => (lose ? percent(rate) : "–");
  return (
    <>
      <span className="ca_visually_hidden">{t("endingsOrder")}</span>
      {endings.map(({ key, label, won, lost, top, barTop }) =>
        isSlim(width) ? (
          <RowLabel key={key} top={top} label={label} value={`${rateOfWins(won)} / ${rateOfLosses(lost)}`} />
        ) : (
          <div key={key}>
            <ViewText left={0} top={barTop - 1} width={rateWidth} strong>
              {rateOfWins(won)}
            </ViewText>
            <ViewText left={layout.labelLeft} top={barTop - 1} width={layout.labelWidth} align="center">
              {label}
            </ViewText>
            <ViewText left={width - rateWidth} top={barTop - 1} width={rateWidth} align="right" strong>
              {rateOfLosses(lost)}
            </ViewText>
          </div>
        ),
      )}
      {draw > 0 && (
        <ViewText left={DRAWS_SQUARE.width + 7} top={DRAWS_SQUARE.y - 2} width={120}>
          {tCount("drawn", draw)}
        </ViewText>
      )}
      <Legend width={width} />
    </>
  );
}

export default {
  key: "ENDINGS",
  label: t("endings"),
  insight: "endings",
  hasSomethingToShow: ({ games }) => games > 0,
  layOut,
  outline,
  Labels,
  OutlineLabels,
};
