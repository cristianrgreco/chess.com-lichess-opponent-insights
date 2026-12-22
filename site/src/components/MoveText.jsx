import { Fragment, useEffect } from "react";
import { usePointer } from "@/hooks/usePointer.js";
import { findMoves } from "@/text/find-moves.js";
import "./MoveText.css";

export function MoveText({ children }) {
  const point = usePointer();

  useEffect(() => () => point?.(null), [point, children]);

  if (!point) return children;
  return findMoves(children).map(({ text, square }, i) =>
    square ? (
      <span
        key={i}
        className="move-text"
        onPointerEnter={() => point(square)}
        onPointerLeave={() => point(null)}
        onPointerCancel={() => point(null)}
      >
        {text}
      </span>
    ) : (
      <Fragment key={i}>{text}</Fragment>
    ),
  );
}
