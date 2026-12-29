import { POINTED_IN_TEXT } from "@site/board/colours.js";
import { pointingAt } from "@site/board/pointing.js";
import { findMoves } from "@site/text/find-moves.js";

export default function MoveText({ children, pointed, onPoint }) {
  return findMoves(children).map(({ text, square }, i) =>
    square ? (
      <span
        key={i}
        className={`ca_move ${pointed?.text === text ? "ca_move--lit" : ""}`.trim()}
        style={{ "--lit": POINTED_IN_TEXT }}
        {...pointingAt(square, (pointedAt) => onPoint(pointedAt && { square, text }))}
      >
        {text}
      </span>
    ) : (
      <span key={i}>{text}</span>
    ),
  );
}
