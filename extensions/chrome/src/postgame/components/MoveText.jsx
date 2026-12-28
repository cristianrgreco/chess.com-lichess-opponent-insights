import { findMoves } from "@site/text/find-moves.js";

export default function MoveText({ children, onPoint }) {
  return findMoves(children).map(({ text, square }, i) =>
    square ? (
      <span
        key={i}
        className="ca_move"
        onPointerEnter={() => onPoint(square)}
        onPointerLeave={() => onPoint(null)}
        onPointerCancel={() => onPoint(null)}
      >
        {text}
      </span>
    ) : (
      <span key={i}>{text}</span>
    ),
  );
}
