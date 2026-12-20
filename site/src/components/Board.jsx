import { useRef, useState } from "react";
import { useText } from "@/hooks/useText.js";

const FILES = "abcdefgh";
const STEPS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const SHAFT = 0.08;
const HEAD = 0.23;

const squareAt = (column, row) => `${FILES[column]}${8 - row}`;

function readSquares(fen) {
  return fen
    .split(" ")[0]
    .split("/")
    .flatMap((rank, row) =>
      Array.from(
        rank.replace(/\d/g, (count) => " ".repeat(count)),
        (letter, column) => ({
          name: squareAt(column, row),
          isDark: (row + column) % 2 === 1,
          piece: letter === " " ? null : letter.toLowerCase(),
          isWhite: letter === letter.toUpperCase(),
        }),
      ),
    );
}

export function Board({ fen, isFlipped = false, marks = {}, targets = [], arrows = [], label, onPick = null }) {
  const squares = readSquares(fen);
  const shown = isFlipped ? squares.toReversed() : squares;

  return (
    <div className="board">
      {onPick ? (
        <PlayableSquares squares={shown} marks={marks} targets={targets} onPick={onPick} />
      ) : (
        <div className="board__squares" role="img" aria-label={label}>
          {shown.map((square) => (
            <span key={square.name} className={classOf(square, marks)}>
              <Piece {...square} />
            </span>
          ))}
        </div>
      )}
      <svg className="board__arrows" viewBox="0 0 8 8" aria-hidden="true">
        {arrows.map(({ uci, tone }) => (
          <path key={uci} className={`arrow arrow--${tone}`} d={arrowPath(uci, isFlipped)} />
        ))}
      </svg>
    </div>
  );
}

function PlayableSquares({ squares, marks, targets, onPick }) {
  const { t, language } = useText();
  const [active, setActive] = useState(squares.find(({ piece }) => piece)?.name);
  const buttons = useRef({});

  function move(event, index) {
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const column = Math.min(7, Math.max(0, (index % 8) + step[0]));
    const row = Math.min(7, Math.max(0, Math.floor(index / 8) + step[1]));
    const { name } = squares[row * 8 + column];
    setActive(name);
    buttons.current[name].focus();
  }

  const describe = ({ name, piece, isWhite }) =>
    piece
      ? t("square", {
          square: name,
          piece: language.pieces[piece].name ?? language.pieces[piece].nom,
          side: t(isWhite ? "white" : "black"),
        })
      : name;

  return (
    <div className="board__squares" role="group" aria-label={t("board")}>
      {squares.map((square, index) => (
        <button
          key={square.name}
          ref={(button) => {
            buttons.current[square.name] = button;
          }}
          type="button"
          className={classOf(square, marks)}
          aria-label={describe(square)}
          tabIndex={square.name === active ? 0 : -1}
          onKeyDown={(event) => move(event, index)}
          onClick={() => {
            setActive(square.name);
            onPick(square.name);
          }}
        >
          <Piece {...square} />
          {targets.includes(square.name) && <span className="square__target" />}
        </button>
      ))}
    </div>
  );
}

const classOf = ({ name, isDark }, marks) =>
  ["square", isDark && "square--dark", marks[name] && `square--${marks[name]}`].filter(Boolean).join(" ");

const Piece = ({ piece, isWhite }) =>
  piece && <img src={`/pieces/${isWhite ? "w" : "b"}${piece.toUpperCase()}.svg`} alt="" draggable={false} />;

function arrowPath(uci, isFlipped) {
  const centre = (square) => {
    const [x, y] = [FILES.indexOf(square[0]) + 0.5, 8 - Number(square[1]) + 0.5];
    return isFlipped ? [8 - x, 8 - y] : [x, y];
  };
  const [x1, y1] = centre(uci.slice(0, 2));
  const [x2, y2] = centre(uci.slice(2, 4));
  const length = Math.hypot(x2 - x1, y2 - y1);
  const [ux, uy] = [(x2 - x1) / length, (y2 - y1) / length];
  const point = (along, across) =>
    `${(x1 + ux * along - uy * across).toFixed(3)} ${(y1 + uy * along + ux * across).toFixed(3)}`;
  const neck = length - 0.42;
  return `M${[
    point(0.3, -SHAFT),
    point(neck, -SHAFT),
    point(neck, -HEAD),
    point(length - 0.04, 0),
    point(neck, HEAD),
    point(neck, SHAFT),
    point(0.3, SHAFT),
  ].join("L")}z`;
}
