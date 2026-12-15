import { KNIGHT_SQUARES } from "@/shared/knight.js";

const SQUARES = Array.from({ length: 64 }, (_, i) => ({ row: Math.floor(i / 8), column: i % 8 }));

export default function ResultsBoard({ summary }) {
  const label = summary
    ? `${summary.win} won, ${summary.draw} drawn, ${summary.lose} lost`
    : "Looking up their recent games";

  return (
    <div
      className="ca_results_board"
      role="img"
      aria-label={label}
      title={summary?.games ? "Each square is a game, newest first" : undefined}
    >
      {SQUARES.map(({ row, column }, i) => {
        const content = summary ? summary.results[i] : KNIGHT_SQUARES[i] && "knight";
        return (
          <i key={i} className={(row + column) % 2 ? "ca_dark" : "ca_light"}>
            {content && <b className={`ca_square--${content}`} style={{ "--ca-order": row + column }} />}
          </i>
        );
      })}
    </div>
  );
}
