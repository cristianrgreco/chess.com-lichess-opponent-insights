import { useEffect } from "react";
import { usePointer } from "@/hooks/usePointer.js";
import { findMoves } from "@/text/find-moves.js";
import "./MoveText.css";

export function MoveText({ children }) {
  const point = usePointer();

  useEffect(() => () => point?.(null), [point, children]);

  if (!point) return <span>{children}</span>;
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
      <span key={i}>{text}</span>
    ),
  );
}
