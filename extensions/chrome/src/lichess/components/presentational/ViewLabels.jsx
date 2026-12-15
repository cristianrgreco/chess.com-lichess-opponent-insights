import { clockTime, percent } from "@/shared/format.js";
import { t, tCount } from "@/shared/i18n.js";
import { isSlim, ROW_HEIGHT, VIEW_HEIGHT } from "@/lichess/tile-layouts.js";

const ENDING_TEXT_OFFSET = 11;
const AXIS_TOP = VIEW_HEIGHT - 13;

export function OpeningLabels({ rows, width }) {
  return rows.map(({ label, accuracy, win, games }, i) => (
    <RowLabel
      key={label}
      index={i}
      label={label}
      note={accuracy === null || isSlim(width) ? "" : t("accuracy", Math.round(accuracy))}
      value={`${win}/${games}`}
      valueLabel={tCount("wonOf", win, games)}
    />
  ));
}

export function EndingLabels({ layout, summary: { win, draw, lose }, width }) {
  if (!layout.mirrored) {
    return layout.rows.map(({ label, detail }, i) => (
      <RowLabel key={label} index={i} label={label} note="" value={detail} />
    ));
  }
  const { endings, labelLeft, labelWidth, rateWidth, footTop, others } = layout.mirrored;
  return (
    <>
      <span className="ca_visually_hidden">{t("endingsOrder")}</span>
      {endings.map(({ key, label, won, lost, top }) => (
        <div key={key}>
          <ViewText left={0} top={top + ENDING_TEXT_OFFSET} width={rateWidth} strong>
            {win ? percent(won.rate) : "–"}
          </ViewText>
          <ViewText left={labelLeft} top={top + ENDING_TEXT_OFFSET} width={labelWidth} align="center">
            {label}
          </ViewText>
          <ViewText left={width - rateWidth} top={top + ENDING_TEXT_OFFSET} width={rateWidth} align="right" strong>
            {lose ? percent(lost.rate) : "–"}
          </ViewText>
        </div>
      ))}
      {draw > 0 && (
        <ViewText left={0} top={footTop} width={120}>
          {tCount("drawn", draw)}
        </ViewText>
      )}
      {others > 0 && (
        <ViewText left={width - 150} top={footTop} width={150} align="right">
          {t("otherCount", others)}
        </ViewText>
      )}
    </>
  );
}

export function ClockLabels({ layout: { labelWidth, bands }, start, width }) {
  return (
    <>
      <ViewText left={0} top={0} width={labelWidth + 90}>
        {t("timePerMove")}
      </ViewText>
      <span className="ca_view_text ca_clock_key">
        {t("rarely")} <i style={{ "--ca-shade": 0.15 }} />
        <i style={{ "--ca-shade": 0.5 }} />
        <i style={{ "--ca-shade": 1 }} /> {t("usually")}
      </span>
      {bands.map(({ name, range, top, height }) => (
        <span key={name} className="ca_view_text ca_clock_band" style={{ left: 0, top, height }}>
          <b>{name}</b>
          {range}
        </span>
      ))}
      <ViewText left={labelWidth} top={AXIS_TOP} width={90}>
        {t("timeLeft", clockTime(start))}
      </ViewText>
      <ViewText left={width - 60} top={AXIS_TOP} width={60} align="right">
        0:00
      </ViewText>
    </>
  );
}

function RowLabel({ index, label, note, value, valueLabel }) {
  return (
    <div className="ca_row_label" style={{ top: index * ROW_HEIGHT }} title={label}>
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
