import { useRef, useState } from "react";
import { columnOf, followPieces, readPieces, rowOf, squareName } from "@/board/pieces.js";
import { ARROWS, drawArrow, inkOn, MARKS, POINTED } from "@/board/colours.js";
import { pictureOf } from "@/board/pictures.js";
import { useBoardColours } from "@/hooks/useBoards.js";
import { useText } from "@/hooks/useText.js";
import "./Board.css";

const STEPS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const FILES = [..."abcdefgh"];
const RANKS = [..."87654321"];
const SQUARES = Array.from({ length: 64 }, (_, i) => ({
  name: squareName(i % 8, Math.floor(i / 8)),
  isDark: (Math.floor(i / 8) + i) % 2 === 1,
}));

const MARK_COLOURS = Object.fromEntries(
  Object.entries(MARKS).flatMap(([tone, [light, dark]]) => [
    [`--mark-${tone}`, light],
    [`--mark-${tone}-dark`, dark],
  ]),
);

function usePieces(fen) {
  const [followed, setFollowed] = useState(() => ({ fen, pieces: followPieces([], readPieces(fen)) }));
  if (followed.fen === fen) return followed.pieces;
  const pieces = followPieces(followed.pieces, readPieces(fen));
  setFollowed({ fen, pieces });
  return pieces;
}

export function Board({
  fen,
  isFlipped = false,
  marks: moved = {},
  picked = null,
  targets = [],
  arrows = [],
  pointed = null,
  hasLabels = false,
  site = "chesscom",
  label,
  describedBy,
  onPick = null,
  canScroll = false,
  canDrag = () => false,
  verdict = null,
  prompt = null,
}) {
  const pieces = usePieces(fen);
  const marks = picked ? { ...moved, [picked]: "on" } : moved;
  const tapped = useRef(null);
  const [light, dark] = useBoardColours(site);
  const [dragging, setDragging] = useState(null);
  const [readPrompt, setReadPrompt] = useState(null);
  const board = useRef(null);
  const place = (square) => {
    const [x, y] = [columnOf(square), rowOf(square)];
    return isFlipped ? [7 - x, 7 - y] : [x, y];
  };
  const squares = isFlipped ? SQUARES.toReversed() : SQUARES;

  function squareUnder(event) {
    const { left, top, width } = board.current.getBoundingClientRect();
    const [x, y] = [event.clientX - left, event.clientY - top].map((pixels) => Math.floor((pixels / width) * 8));
    if (x < 0 || x > 7 || y < 0 || y > 7) return null;
    return isFlipped ? squareName(7 - x, 7 - y) : squareName(x, y);
  }

  function pointAt(event) {
    const { left, top, width } = board.current.getBoundingClientRect();
    return { x: (event.clientX - left) / width, y: (event.clientY - top) / width };
  }

  function startDrag(event) {
    tapped.current = null;
    const square = squareUnder(event);
    if (!onPick || event.button !== 0 || !square) return;
    const isScrolling = canScroll && event.pointerType === "touch" && square !== picked;
    if (isScrolling || !canDrag(square)) {
      tapped.current = square;
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    const wasPicked = square === picked;
    const held = wasPicked ? square : onPick(square);
    setDragging({ pressed: square, square: held ?? square, ...pointAt(event), isMoving: false, wasPicked });
  }

  function moveDrag(event) {
    if (!dragging) return;
    setDragging({ ...dragging, ...pointAt(event), isMoving: true });
  }

  function endDrag(event) {
    const target = squareUnder(event);
    if (!dragging) return;
    setDragging(null);
    if (target && target !== dragging.pressed) onPick(target);
    else if (target === dragging.pressed && dragging.wasPicked && !dragging.isMoving) onPick(target);
  }

  function endTap(event) {
    const tap = tapped.current;
    tapped.current = null;
    if (tap && tap === squareUnder(event)) onPick(tap);
  }

  return (
    <div
      ref={board}
      className={[
        "board",
        onPick && "board--playable",
        canScroll && "board--scrolls",
        dragging?.isMoving && "board--dragging",
      ]
        .filter(Boolean)
        .join(" ")}
      style={{
        "--square": light,
        "--square-dark": dark,
        "--ink-on-light": inkOn(light),
        "--ink-on-dark": inkOn(dark),
        ...MARK_COLOURS,
        "--pointed": POINTED,
      }}
      onPointerDown={(event) => {
        if (prompt) setReadPrompt(prompt.key);
        startDrag(event);
      }}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={() => {
        tapped.current = null;
        setDragging(null);
      }}
      onMouseDown={(event) => onPick && event.preventDefault()}
      onClick={endTap}
    >
      {onPick ? (
        <PlayableSquares
          label={label}
          describedBy={describedBy}
          squares={squares}
          pieces={pieces}
          marks={marks}
          picked={picked}
          onPick={(square) => {
            if (prompt) setReadPrompt(prompt.key);
            return onPick(square);
          }}
          canDrag={canDrag}
        />
      ) : (
        <div className="board__squares" role={label ? "img" : undefined} aria-label={label || undefined}>
          {squares.map((square) => (
            <span key={square.name} className={classOf(square, marks)} />
          ))}
        </div>
      )}
      {pointed && <Pointed place={place(pointed)} />}
      {hasLabels && <Labels isFlipped={isFlipped} />}
      <div className="board__pieces" aria-hidden="true">
        {pieces.map(({ id, square, code }) => {
          const isHeld = dragging?.isMoving && dragging.square === square;
          const [x, y] = isHeld ? [dragging.x * 8 - 0.5, dragging.y * 8 - 0.5] : place(square);
          return (
            <img
              key={id}
              className={`piece ${isHeld ? "piece--held" : ""}`}
              src={pictureOf(code)}
              alt=""
              draggable={false}
              style={{ translate: `${x * 100}% ${y * 100}%` }}
            />
          );
        })}
      </div>
      {targets.length > 0 && (
        <div className="board__targets" aria-hidden="true">
          {targets.map((square) => {
            const [x, y] = place(square);
            const isCapture = pieces.some((piece) => piece.square === square);
            return (
              <span
                key={square}
                className={`target ${isCapture ? "target--capture" : ""}`}
                style={{ translate: `${x * 100}% ${y * 100}%` }}
              />
            );
          })}
        </div>
      )}
      <svg className="board__arrows" viewBox="0 0 8 8" aria-hidden="true">
        {arrows.map(({ uci, tone }) => (
          <Arrow key={uci} uci={uci} tone={tone} site={site} isFlipped={isFlipped} />
        ))}
      </svg>
      {verdict && <Verdict key={verdict.square} place={place(verdict.square)} isGood={verdict.isGood} />}
      {prompt && prompt.key !== readPrompt && (
        <div className="board__prompt" aria-hidden="true" onAnimationEnd={() => setReadPrompt(prompt.key)}>
          <span>
            <b>{prompt.title}</b>
            {prompt.text}
          </span>
        </div>
      )}
    </div>
  );
}

function Labels({ isFlipped }) {
  const files = isFlipped ? FILES.toReversed() : FILES;
  const ranks = isFlipped ? RANKS.toReversed() : RANKS;
  return (
    <div className="board__labels" aria-hidden="true">
      <span className="board__ranks">
        {ranks.map((rank) => (
          <span key={rank}>{rank}</span>
        ))}
      </span>
      <span className="board__files">
        {files.map((file) => (
          <span key={file}>{file}</span>
        ))}
      </span>
    </div>
  );
}

const Pointed = ({ place: [x, y] }) => (
  <div className="board__targets" aria-hidden="true">
    <span className="pointed" style={{ translate: `${x * 100}% ${y * 100}%` }} />
  </div>
);

const SPARKS = 10;

function Verdict({ place: [x, y], isGood }) {
  return (
    <div className="board__targets" aria-hidden="true">
      <span
        className={`verdict verdict--${isGood ? "good" : "bad"} ${y === 0 ? "verdict--below" : ""} ${x === 7 ? "verdict--left" : ""}`}
        style={{ translate: `${x * 100}% ${y * 100}%` }}
      >
        {isGood &&
          Array.from({ length: SPARKS }, (_, i) => (
            <i key={i} className="verdict__spark" style={{ "--angle": `${(360 / SPARKS) * i}deg` }} />
          ))}
        <Mark isGood={isGood} />
      </span>
    </div>
  );
}

export const Mark = ({ isGood }) => (
  <svg className={`mark mark--${isGood ? "good" : "bad"}`} viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="11" />
    <path d={isGood ? "m7 12.5 3.5 3.5L17 9" : "m8.5 8.5 7 7m0-7-7 7"} />
  </svg>
);

function PlayableSquares({ label, describedBy, squares, pieces, marks, picked, onPick, canDrag }) {
  const { t, language } = useText();
  const codes = new Map(pieces.map(({ square, code }) => [square, code]));
  const [active, setActive] = useState(() => pieces[0]?.square ?? squares[0].name);
  const buttons = useRef({});
  const pickedFrom = useRef(null);

  function goTo(square) {
    setActive(square);
    buttons.current[square].focus();
  }

  function pick(square) {
    const from = square === picked ? pickedFrom.current : null;
    const held = onPick(square);
    pickedFrom.current = held && held !== square ? square : null;
    if (from ?? held) goTo(from ?? held);
  }

  function move(event, index) {
    if (event.key === "Escape" && picked) pick(picked);
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const column = Math.min(7, Math.max(0, (index % 8) + step[0]));
    const row = Math.min(7, Math.max(0, Math.floor(index / 8) + step[1]));
    goTo(squares[row * 8 + column].name);
  }

  function describe(name) {
    const code = codes.get(name);
    if (!code) return name;
    const side = t(code === code.toUpperCase() ? "white" : "black");
    return t("square", { square: name, piece: language.pieces[code.toLowerCase()].name, side });
  }

  return (
    <div className="board__squares" role="group" aria-label={label || t("board")} aria-describedby={describedBy}>
      {squares.map((square, index) => (
        <button
          key={square.name}
          ref={(button) => {
            buttons.current[square.name] = button;
          }}
          type="button"
          className={[
            classOf(square, marks),
            canDrag(square.name) && "square--movable",
            square.name === picked && "square--picked",
          ]
            .filter(Boolean)
            .join(" ")}
          aria-label={describe(square.name)}
          aria-pressed={square.name === picked || undefined}
          tabIndex={square.name === active ? 0 : -1}
          onKeyDown={(event) => move(event, index)}
          onClick={(event) => {
            setActive(square.name);
            if (event.detail === 0) pick(square.name);
          }}
        />
      ))}
    </div>
  );
}

const classOf = ({ name, isDark }, marks) =>
  ["square", isDark && "square--dark", marks[name] && `square--${marks[name]}`].filter(Boolean).join(" ");

function Arrow({ uci, tone, site, isFlipped }) {
  const { colours, opacity, shape } = ARROWS[site] ?? ARROWS.chesscom;
  const centre = (square) => {
    const [x, y] = [columnOf(square) + 0.5, rowOf(square) + 0.5];
    return isFlipped ? [8 - x, 8 - y] : [x, y];
  };
  return (
    <path
      className={`arrow arrow--${tone}`}
      fill={colours[tone]}
      opacity={opacity}
      d={drawArrow(centre(uci.slice(0, 2)), centre(uci.slice(2, 4)), shape)}
    />
  );
}
