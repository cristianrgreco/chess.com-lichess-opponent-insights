import { ARROWS, drawArrow, MARKS, POINTED } from "@site/board/colours.js";
import { pictureOf } from "@site/board/pictures.js";
import { columnOf, readPieces, rowOf } from "@site/board/pieces.js";
import { t } from "@/shared/i18n.js";

const POINTED_EDGE = 0.13;

export default function Position({
  fen,
  side,
  site,
  colours: [light, dark],
  played = null,
  arrow = null,
  pointed = null,
}) {
  const turn = (coordinate) => (side === "black" ? 7 - coordinate : coordinate);
  return (
    <svg className="ca_position" viewBox="0 0 8 8" role="img" aria-label={t("hookPosition")}>
      <rect fill={light} width="8" height="8" />
      {Array.from({ length: 32 }, (_, i) => {
        const y = Math.floor(i / 4);
        return <rect key={i} fill={dark} x={(i % 4) * 2 + ((y + 1) % 2)} y={y} width="1" height="1" />;
      })}
      {played && <Played move={played} turn={turn} />}
      {readPieces(fen).map(({ square, code }) => (
        <image
          key={square}
          href={pictureOf(code)}
          x={turn(columnOf(square))}
          y={turn(rowOf(square))}
          width="1"
          height="1"
        />
      ))}
      {pointed && <Pointed square={pointed} turn={turn} />}
      {arrow && <Arrow arrow={arrow} site={site} turn={turn} />}
    </svg>
  );
}

function Played({ move: { uci, tone }, turn }) {
  return [uci.slice(0, 2), uci.slice(2, 4)].map((square) => {
    const [column, row] = [columnOf(square), rowOf(square)];
    return (
      <rect key={square} fill={MARKS[tone][(column + row) % 2]} x={turn(column)} y={turn(row)} width="1" height="1" />
    );
  });
}

function Pointed({ square, turn }) {
  return (
    <rect
      fill={POINTED.fill}
      stroke={POINTED.edge}
      strokeWidth={POINTED_EDGE}
      x={turn(columnOf(square)) + POINTED_EDGE / 2}
      y={turn(rowOf(square)) + POINTED_EDGE / 2}
      width={1 - POINTED_EDGE}
      height={1 - POINTED_EDGE}
    />
  );
}

function Arrow({ arrow: { uci, tone }, site, turn }) {
  const { colours, opacity, shape } = ARROWS[site];
  const centre = (square) => [turn(columnOf(square)) + 0.5, turn(rowOf(square)) + 0.5];
  return (
    <path
      fill={colours[tone]}
      opacity={opacity}
      d={drawArrow(centre(uci.slice(0, 2)), centre(uci.slice(2, 4)), shape)}
    />
  );
}
