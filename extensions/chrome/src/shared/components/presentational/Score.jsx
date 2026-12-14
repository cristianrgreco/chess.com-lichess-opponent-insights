import { percent } from "@/shared/format.js";
import { RESULTS } from "@/shared/summary.js";

const MIN_GAMES_FOR_A_PERCENTAGE = 10;
const RESULT_LABELS = { win: "won", draw: "drawn", lose: "lost" };

export default function Score({ summary, opponentColour }) {
  return (
    <div className="ca_score">
      <strong className="ca_score__rate">{formatWinRate(summary)}</strong>
      <span className="ca_score__label">won as {opponentColour === "white" ? "White" : "Black"}</span>
      <ul className="ca_score__results">
        {RESULTS.map((result) => (
          <li key={result}>
            <i className={`ca_square ca_square--${result}`} />
            {summary[result]} {RESULT_LABELS[result]}
          </li>
        ))}
      </ul>
      <Streak summary={summary} />
    </div>
  );
}

function formatWinRate({ games, win, winRate }) {
  if (games === 0) return "–";
  return games < MIN_GAMES_FOR_A_PERCENTAGE ? `${win}/${games}` : percent(winRate);
}

function Streak({ summary: { streak, tilt, games } }) {
  if (!streak || games === 0) {
    return null;
  }
  const lost = streak < 0;
  const length = Math.abs(streak);
  return (
    <p className={`ca_streak ca_streak--${lost ? "lose" : "win"}`}>
      {tilt ? "Tilt: lost" : lost ? "Lost" : "Won"} last {length > 1 ? length : "game"}
    </p>
  );
}
