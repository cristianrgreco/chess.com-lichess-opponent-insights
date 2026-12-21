import { t } from "@/shared/i18n.js";

const PIECES = import.meta.glob("@pieces/*.svg", { eager: true, query: "?url", import: "default" });
const PICTURES = Object.fromEntries(
  Object.entries(PIECES).map(([path, picture]) => [path.split("/").pop().replace(".svg", ""), picture]),
);
const FILES = "abcdefgh";
const SHAFT = 0.1;
const HEAD = 0.28;

const readPieces = (fen) =>
  fen
    .split(" ")[0]
    .split("/")
    .flatMap((rank, y) =>
      Array.from(
        rank.replace(/\d/g, (count) => " ".repeat(count)),
        (letter, x) => ({ x, y, letter }),
      ),
    )
    .filter(({ letter }) => letter !== " ");

export default function Position({ fen, side, colours: [light, dark], arrow = null }) {
  const turn = (coordinate) => (side === "black" ? 7 - coordinate : coordinate);
  return (
    <svg className="ca_position" viewBox="0 0 8 8" role="img" aria-label={t("hookPosition")}>
      <rect fill={light} width="8" height="8" />
      {Array.from({ length: 32 }, (_, i) => {
        const y = Math.floor(i / 4);
        return <rect key={i} fill={dark} x={(i % 4) * 2 + ((y + 1) % 2)} y={y} width="1" height="1" />;
      })}
      {readPieces(fen).map(({ x, y, letter }) => (
        <image
          key={`${x}${y}`}
          href={PICTURES[(letter === letter.toUpperCase() ? "w" : "b") + letter.toUpperCase()]}
          x={turn(x)}
          y={turn(y)}
          width="1"
          height="1"
        />
      ))}
      {arrow && (
        <path className={`ca_position__arrow ca_position__arrow--${arrow.tone}`} d={drawArrow(arrow.uci, turn)} />
      )}
    </svg>
  );
}

function drawArrow(uci, turn) {
  const centre = (square) => [turn(FILES.indexOf(square[0])) + 0.5, turn(8 - Number(square[1])) + 0.5];
  const [x1, y1] = centre(uci.slice(0, 2));
  const [x2, y2] = centre(uci.slice(2, 4));
  const length = Math.hypot(x2 - x1, y2 - y1);
  const [ux, uy] = [(x2 - x1) / length, (y2 - y1) / length];
  const point = (along, across) =>
    `${(x1 + ux * along - uy * across).toFixed(3)} ${(y1 + uy * along + ux * across).toFixed(3)}`;
  const neck = length - 0.5;
  const corners = [
    [0.25, -SHAFT],
    [neck, -SHAFT],
    [neck, -HEAD],
    [length, 0],
    [neck, HEAD],
    [neck, SHAFT],
    [0.25, SHAFT],
  ];
  return `M${corners.map(([along, across]) => point(along, across)).join("L")}z`;
}
