import { t } from "@/shared/i18n.js";
import { boardFrame, squareOnBoard, TILES } from "@/lichess/tile-layouts.js";

const TILE_SIZE = 24;
const COLLAPSED_SIZE = 0.5;

export default function TileBoard({ layout, width, waiting = false }) {
  const frame = boardFrame(width);
  return (
    <div
      className={`ca_tiles ${waiting ? "ca_tiles--waiting" : ""}`}
      title={layout.board && !waiting ? t("eachSquareIsAGame") : undefined}
      aria-hidden="true"
    >
      <div
        className={`ca_tiles__board ${layout.board ? "" : "ca_tiles__board--hidden"}`}
        style={{ width: frame.size, height: frame.size, top: frame.top }}
      >
        {Array.from({ length: TILES }, (_, i) => (
          <i key={i} className={squareShade(i)} />
        ))}
      </div>
      {Array.from({ length: TILES }, (_, i) => (
        <Tile key={i} order={i} tile={layout.tiles[i]} home={squareOnBoard(frame, i)} onBoard={Boolean(layout.board)} />
      ))}
    </div>
  );
}

function Tile({ order, tile, home, onBoard }) {
  const tone = tile ? `ca_tile--${tile.tone}` : "";
  return (
    <b
      className={`ca_tile ${squareShade(order)} ${tone} ${onBoard ? "ca_tile--on-board" : ""}`}
      style={{
        transform: toTransform(tile ?? collapse(home)),
        opacity: tile ? 1 : 0,
        "--ca-order": order,
        "--ca-shade": tile?.shade,
      }}
    />
  );
}

const squareShade = (i) => ((Math.floor(i / 8) + i) % 2 ? "ca_dark" : "ca_light");

const collapse = ({ x, y, width, height }) => ({
  x: x + width / 2,
  y: y + height / 2,
  width: COLLAPSED_SIZE,
  height: COLLAPSED_SIZE,
});

const toTransform = ({ x, y, width, height }) =>
  `translate(${x}px, ${y}px) scale(${width / TILE_SIZE}, ${height / TILE_SIZE})`;
