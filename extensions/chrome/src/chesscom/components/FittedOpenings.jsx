import { fitOpenings } from "@/chesscom/fit-openings.js";
import useTallWindow from "@/chesscom/hooks/useTallWindow.js";

export default function FittedOpenings({ openings, className = "", children }) {
  const { rows, isFull, room, name, variations, gap } = fitOpenings(openings, useTallWindow());
  return (
    <ul
      className={`ca_openings ${className}`}
      style={{
        "--ca-name-height": `${name}px`,
        "--ca-variations-height": `${variations}px`,
        "--ca-outline-height": `${room}px`,
        gap,
        minHeight: isFull ? room : undefined,
      }}
    >
      {rows.map(children)}
    </ul>
  );
}
