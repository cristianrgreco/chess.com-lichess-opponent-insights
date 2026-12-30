import { useId, useState } from "react";
import "./RatingChart.css";

const WIDTH = 1000;
const HEIGHT = 300;
const STEPS = [10, 20, 25, 50, 100, 200];
const MOST_LINES = 5;
const LABEL_GAP = 9;

const signed = (value) => (value > 0 ? `+${value}` : `${value}`.replace("-", "−"));

function scaleOf(values) {
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const room = Math.max(6, (high - low) * 0.1);
  const [bottom, top] = [low - room, high + room];
  const step = STEPS.find((size) => (top - bottom) / size <= MOST_LINES) ?? 500;
  const first = Math.ceil(bottom / step) * step;
  const marks = Array.from({ length: Math.floor((top - first) / step) + 1 }, (_, i) => first + i * step);
  return { marks, at: (value) => 1 - (value - bottom) / (top - bottom) };
}

function apart(ends) {
  const placed = ends.toSorted((a, b) => a.top - b.top);
  placed.forEach((end, i) => {
    if (i > 0 && end.top - placed[i - 1].top < LABEL_GAP) end.top = placed[i - 1].top + LABEL_GAP;
  });
  return placed;
}

export function RatingChart({ lines, band = null, dots = [], dates, label, describe = null, isChange = false }) {
  const id = useId();
  const [picked, setPicked] = useState(null);
  const values = lines.flatMap(({ points }) => points.map(({ y }) => y));
  const { marks, at } = scaleOf([...values, ...(band ? band.flatMap(({ low, high }) => [low, high]) : [])]);
  const toPath = (points) =>
    points.map(({ x, y }, i) => `${i ? "L" : "M"}${(x * WIDTH).toFixed(1)} ${(at(y) * HEIGHT).toFixed(1)}`).join("");
  const main = lines[0].points;
  const shown = picked === null ? null : main[picked];
  const write = (value) => (isChange ? signed(Math.round(value)) : Math.round(value));
  const ends = apart(
    lines.map(({ name, points, end }) => ({ name, end, value: points.at(-1).y, top: at(points.at(-1).y) * 100 })),
  );
  const point = (event) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - left) / width;
    const distances = main.map(({ x }) => Math.abs(x - share));
    setPicked(distances.indexOf(Math.min(...distances)));
  };

  return (
    <div className="rating-chart">
      <div
        className="rating-chart__plot"
        onPointerMove={describe ? point : undefined}
        onPointerDown={describe ? point : undefined}
        onPointerLeave={(event) => event.pointerType === "mouse" && setPicked(null)}
      >
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" role="img" aria-label={label}>
          {marks.map((mark) => (
            <path key={mark} className="rating-chart__mark" d={`M0 ${at(mark) * HEIGHT}H${WIDTH}`} />
          ))}
          {band && (
            <path
              className="rating-chart__band"
              d={`${toPath(band.map(({ x, high }) => ({ x, y: high })))}${toPath(
                band.toReversed().map(({ x, low }) => ({ x, y: low })),
              ).replace("M", "L")}z`}
            />
          )}
          {lines.toReversed().map(({ name, points }) => (
            <path key={name} className={`rating-chart__line rating-chart__line--${name}`} d={toPath(points)} />
          ))}
          {shown && <path className="rating-chart__cursor" d={`M${shown.x * WIDTH} 0V${HEIGHT}`} />}
        </svg>
        {marks.map((mark) => (
          <span key={mark} className="rating-chart__value" style={{ top: `${at(mark) * 100}%` }}>
            {write(mark)}
          </span>
        ))}
        {dots.map(({ x, y }) => (
          <span key={x} className="rating-chart__dot" style={{ left: `${x * 100}%`, top: `${at(y) * 100}%` }} />
        ))}
        {ends.map(({ name, value, top, end }) => (
          <span key={name} className={`rating-chart__end rating-chart__end--${name}`} style={{ top: `${top}%` }}>
            {end ?? write(value)}
          </span>
        ))}
        {describe && (
          <input
            id={id}
            className="rating-chart__slider"
            type="range"
            min="0"
            max={main.length - 1}
            value={picked ?? main.length - 1}
            aria-label={label}
            aria-valuetext={describe(picked ?? main.length - 1)}
            onChange={(event) => setPicked(Number(event.target.value))}
            onBlur={() => setPicked(null)}
          />
        )}
      </div>
      <div className="rating-chart__dates" aria-hidden="true">
        {shown ? (
          <b>{describe(picked)}</b>
        ) : (
          dates.map(({ x, name }) => (
            <span key={x} style={{ left: `${x * 100}%` }}>
              {name}
            </span>
          ))
        )}
      </div>
    </div>
  );
}

export function RatingLine({ points }) {
  const { at } = scaleOf(points);
  const path = points
    .map((y, i) => `${i ? "L" : "M"}${((i / (points.length - 1)) * WIDTH).toFixed(1)} ${(at(y) * HEIGHT).toFixed(1)}`)
    .join("");
  return (
    <svg className="rating-line" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}
