import { useEffect } from "react";
import { POINTED_IN_TEXT } from "@/board/colours.js";
import { pointingAt } from "@/board/pointing.js";
import { usePointer } from "@/hooks/usePointer.js";
import { findMoves } from "@/text/find-moves.js";
import "./MoveText.css";

export function MoveText({ children }) {
  const pointer = usePointer();
  const point = pointer?.point;

  useEffect(() => () => point?.(null), [point, children]);

  if (!point) return <span>{children}</span>;
  return findMoves(children).map(({ text, square }, i) =>
    square ? (
      <span
        key={i}
        className={`move-text ${pointer.pointed?.text === text ? "move-text--lit" : ""}`.trim()}
        style={{ "--lit": POINTED_IN_TEXT }}
        {...pointingAt(square, (pointed) => point(pointed && { square, text }), pointer.showBoard)}
      >
        {text}
      </span>
    ) : (
      <span key={i}>{text}</span>
    ),
  );
}
