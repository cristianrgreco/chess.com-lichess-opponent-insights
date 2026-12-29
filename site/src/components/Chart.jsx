import { useId } from "react";
import { otherSide } from "@insights/board.js";
import { formatClock } from "@insights/clocks.js";
import { hasClocks } from "@insights/game.js";
import { useText } from "@/hooks/useText.js";
import { moveName } from "@/text/describe.js";
import "./Chart.css";

const WIDTH = 1200;
const HEIGHT = 130;
const BARS_HEIGHT = 50;
const LONGEST_BAR = 23;
const TYPICAL_SHARE = 0.93;

const pointsOf = (chances, plies) =>
  chances.map((chance, ply) => `L${((ply / plies) * WIDTH).toFixed(1)} ${(HEIGHT * (1 - chance / 100)).toFixed(1)}`);

export function ChancesArea({ chances, plies, side, children, label, ...handlers }) {
  const end = ((chances.length - 1) / plies) * WIDTH;
  return (
    <svg
      className="chart"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
      {...handlers}
    >
      {chances.length > 0 && (
        <>
          <path className={`chart__part--${otherSide(side)}`} d={`M0 0H${end}V${HEIGHT}H0z`} />
          <path
            className={`chart__part--${side}`}
            d={`M0 ${HEIGHT}${pointsOf(chances, plies).join("")}L${end} ${HEIGHT}z`}
          />
        </>
      )}
      <path className="chart__middle" d={`M0 ${HEIGHT / 2}H${WIDTH}`} />
      {children}
    </svg>
  );
}

export function ChancesLine({ chances, plies }) {
  const line = pointsOf(chances, plies).join("");
  const end = ((chances.length - 1) / plies) * WIDTH;
  return (
    <svg className="chances-line" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
      <path className="chances-line__area" d={`M0 ${HEIGHT}${line}L${end} ${HEIGHT}z`} />
      <path className="chances-line__middle" d={`M0 ${HEIGHT / 2}H${WIDTH}`} />
      <path className="chances-line__line" d={line.replace("L", "M")} />
    </svg>
  );
}

export function CheckedMoves({ checking, checked, plies }) {
  const mark = (ply) => `M${(((ply + 1) / plies) * WIDTH).toFixed(1)} 0V1`;
  return (
    <svg className="checked-moves" viewBox={`0 0 ${WIDTH} 1`} preserveAspectRatio="none" aria-hidden="true">
      {checked.map((ply) => (
        <path key={ply} className="checked-moves__done" d={mark(ply)} />
      ))}
      {checking.map((ply) => (
        <path key={ply} className="checked-moves__now" d={mark(ply)} />
      ))}
    </svg>
  );
}

function followPointer(plies, onMove, onRelease) {
  const point = (event) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const share = Math.min(1, Math.max(0, (event.clientX - left) / width));
    onMove(Math.round(share * plies));
  };
  return {
    onPointerDown: (event) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      point(event);
    },
    onPointerMove: (event) => event.currentTarget.hasPointerCapture(event.pointerId) && point(event),
    onPointerUp: onRelease,
  };
}

export function Chart({ game, analysis, position, onMove, onRelease, isPlain }) {
  const { t } = useText();
  const id = useId();
  const { chances, story, moments } = analysis;
  const plies = game.moves.length;
  const at = (ply) => `M${((ply / plies) * WIDTH).toFixed(1)} 0V${HEIGHT}`;
  const turn = moments.find(({ ply }) => ply === story.turn);
  const name = position === 0 ? t("start") : moveName(game, position - 1);
  const chance = t("accuracy", { accuracy: Math.round(chances[position]) });

  return (
    <section className="chances">
      <div className="chances__heading">
        <h2>
          <label htmlFor={id}>{t("yourChances")}</label>
        </h2>
        <b>{isPlain ? name : `${name}, ${chance}`}</b>
      </div>
      <ChancesArea
        chances={chances}
        plies={plies}
        side={game.side}
        label={t("chancesLabel")}
        {...followPointer(plies, onMove, onRelease)}
      >
        {turn && (
          <path
            className={`chart__turn chart__turn--${turn.after >= turn.before ? "good" : "bad"}`}
            d={at(turn.ply + 1)}
          />
        )}
        <path className="chart__cursor" d={at(position)} />
      </ChancesArea>
      <input
        id={id}
        className="chances__slider"
        type="range"
        min="0"
        max={plies}
        value={position}
        aria-valuetext={name}
        onChange={(event) => onMove(Number(event.target.value))}
      />
    </section>
  );
}

export function TimeBars({ game, turn, onMove, onRelease }) {
  const { t } = useText();
  if (!hasClocks(game)) return null;
  const spent = game.moves.map((move) => move.spent);
  const sorted = spent.toSorted((a, b) => a - b);
  const typical = sorted[Math.floor(sorted.length * TYPICAL_SHARE)];
  const most = Math.max(1, Math.min(sorted.at(-1), typical * 2.5));
  const pairs = Math.ceil(spent.length / 2);
  const longest = t("secondsPerMove", { longest: Math.round(sorted.at(-1)) });
  const total = (isMine) =>
    formatClock(game.moves.filter(({ mine }) => mine === isMine).reduce((sum, move) => sum + move.spent, 0));

  return (
    <section className="pace">
      <h2>{t("timeSpent")}</h2>
      <p className="pace__total">
        {t("you")} <b>{total(true)}</b>
      </p>
      <p className="pace__total">
        {t("them")} <b>{total(false)}</b>
      </p>
      <svg
        className="times"
        viewBox={`0 0 ${WIDTH} ${BARS_HEIGHT}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={longest}
        {...followPointer(game.moves.length, onMove, onRelease)}
      >
        {game.moves.map(({ ply, mine }) => {
          const height = Math.max(1, Math.min(1, spent[ply] / most) * LONGEST_BAR);
          const isTurn = ply === turn && mine && game.result !== "won";
          const colour = isTurn ? "turn" : mine ? game.side : otherSide(game.side);
          return (
            <rect
              key={ply}
              className={`times__bar--${colour}`}
              x={(Math.floor(ply / 2) / pairs) * WIDTH + 1}
              y={mine ? BARS_HEIGHT / 2 - 1 - height : BARS_HEIGHT / 2 + 1}
              width={WIDTH / pairs - 3}
              height={height}
            />
          );
        })}
      </svg>
    </section>
  );
}
