import { clockTime, percent, secondsPerMove } from "@/shared/format.js";
import { t, tCount } from "@/shared/i18n.js";
import { DRAWS_SQUARE, isSlim, VIEW_HEIGHT } from "@/lichess/tile-layouts.js";

const AXIS_TOP = VIEW_HEIGHT - 13;
const SLOWEST_TOP = 19;
const SLOWEST_WIDTH = 44;

export function OpeningLabels({ rows, width }) {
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

export function EndingLabels({ layout, summary: { win, draw, lose }, width }) {
  const { endings, rateWidth, labelLeft, labelWidth } = layout;
  const rateOfWins = ({ rate }) => (win ? percent(rate) : "–");
  const rateOfLosses = ({ rate }) => (lose ? percent(rate) : "–");
  return (
    <>
      <span className="ca_visually_hidden">{t("endingsOrder")}</span>
      {endings.map(({ key, label, won, lost, top, barTop }) =>
        isSlim(width) ? (
          <RowLabel key={key} top={top} label={label} note="" value={`${rateOfWins(won)} / ${rateOfLosses(lost)}`} />
        ) : (
          <div key={key}>
            <ViewText left={0} top={barTop - 1} width={rateWidth} strong>
              {rateOfWins(won)}
            </ViewText>
            <ViewText left={labelLeft} top={barTop - 1} width={labelWidth} align="center">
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
    </>
  );
}

export function ClockLabels({ layout: { slowest }, start, width }) {
  const slowestLeft = Math.max(0, Math.min(width - SLOWEST_WIDTH, slowest.middle - SLOWEST_WIDTH / 2));
  return (
    <>
      <ViewText left={0} top={0} width={width}>
        {t("timePerMove")}
      </ViewText>
      <ViewText left={slowestLeft} top={SLOWEST_TOP} width={SLOWEST_WIDTH} align="center" strong>
        {secondsPerMove(slowest.median)}
      </ViewText>
      <ViewText left={0} top={AXIS_TOP} width={width - 60}>
        {t("timeLeft", clockTime(start))}
      </ViewText>
      <ViewText left={width - 60} top={AXIS_TOP} width={60} align="right">
        0:00
      </ViewText>
    </>
  );
}

function RowLabel({ top, label, note, value, valueLabel }) {
  return (
    <div className="ca_row_label" style={{ top }} title={label}>
      <b>{label}</b>
      <span>{note}</span>
      <em aria-label={valueLabel}>{value}</em>
    </div>
  );
}

function ViewText({ left, top, width, align = "left", strong = false, children }) {
  return (
    <span
      className={`ca_view_text ${strong ? "ca_view_text--strong" : ""}`}
      style={{ left, top, width, textAlign: align }}
    >
      {children}
    </span>
  );
}
