export function GameFrame({ story, board, children = null }) {
  return (
    <div className="game">
      <div className="game__story">{story}</div>
      <div className="game__board-column">
        <div className="game__board">{board}</div>
      </div>
      <div className="game__rest">{children}</div>
    </div>
  );
}

export const Position = ({ chance, children }) => (
  <div className="game__position">
    <div className="chance-bar" aria-hidden="true">
      <div style={{ height: `${chance}%` }} />
    </div>
    {children}
  </div>
);
