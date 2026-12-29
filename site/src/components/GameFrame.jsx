import { otherSide } from "@insights/board.js";
import "./GameFrame.css";

export function GameFrame({ story, board, chart = null, children = null, boardRef = null }) {
  return (
    <div className="game">
      <div className="game__story">{story}</div>
      <div className="game__board-column">
        <div className="game__board" ref={boardRef}>
          {board}
        </div>
        {chart}
      </div>
      <div className="game__rest">{children}</div>
    </div>
  );
}

export const Position = ({ chance, side, children }) => (
  <div className="game__position">
    <div className={`chance-bar chance-bar__part--${otherSide(side)}`} aria-hidden="true">
      <div className={`chance-bar__part--${side}`} style={{ height: `${chance}%` }} />
    </div>
    {children}
  </div>
);
