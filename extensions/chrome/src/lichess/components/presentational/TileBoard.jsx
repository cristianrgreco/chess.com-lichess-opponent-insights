import { t } from "@/shared/i18n.js";
import { boardFrame, squareOnBoard, TILES } from "@/lichess/tile-layouts.js";

const TILE_SIZE = 24;
const COLLAPSED_SIZE = 0.5;
const BAR_RADIUS = 2;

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
      {layout.tracks?.map(({ x, y, width, height }) => (
        <i key={`${x} ${y}`} className="ca_track" style={{ left: x, top: y, width, height }} />
      ))}
      {Array.from({ length: TILES }, (_, i) => (
        <Tile key={i} order={i} tile={layout.tiles[i]} home={squareOnBoard(frame, i)} onBoard={Boolean(layout.board)} />
      ))}
    </div>
  );
}

function Tile({ order, tile, home, onBoard }) {
  const tone = tile ? `ca_tile--${tile.tone}` : "";
  const merged = tile?.merged ? "ca_tile--merged" : "";
  return (
    <b
      className={`ca_tile ${squareShade(order)} ${tone} ${merged} ${onBoard ? "ca_tile--on-board" : ""}`}
      style={{
        transform: toTransform(tile ?? collapse(home)),
        opacity: tile && !tile.merged ? 1 : 0,
        borderRadius: tile?.bar ? toBarRadius(tile) : undefined,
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

const toBarRadius = ({ width, height }) =>
  `${(BAR_RADIUS * TILE_SIZE) / width}px / ${(BAR_RADIUS * TILE_SIZE) / height}px`;

const toTransform = ({ x, y, width, height }) =>
  `translate(${x}px, ${y}px) scale(${width / TILE_SIZE}, ${height / TILE_SIZE})`;
