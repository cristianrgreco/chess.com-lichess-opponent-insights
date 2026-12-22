import { percent } from "@/shared/format.js";
import { t, tCount, tSide } from "@/shared/i18n.js";
import { RESULT_MESSAGES, RESULTS } from "@/shared/summary.js";

const MIN_GAMES_FOR_A_PERCENTAGE = 10;

export default function Score({ summary, opponentColour }) {
  return (
    <div className="ca_score">
      <strong className="ca_score__rate">{formatWinRate(summary)}</strong>
      <span className="ca_score__label">{t("wonAs", tSide(opponentColour))}</span>
      <ul className="ca_score__results">
        {RESULTS.map((result) => (
          <li key={result}>
            <i className={`ca_square ca_square--${result}`} />
            {tCount(RESULT_MESSAGES[result], summary[result])}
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
  return (
    <p className={`ca_streak ca_streak--${streak < 0 ? "lose" : "win"}`}>
      {describeStreak(Math.abs(streak), streak < 0, tilt)}
    </p>
  );
}

function describeStreak(length, lost, tilt) {
  if (tilt) return t("tiltStreak", length);
  if (length === 1) return t(lost ? "lostLastGame" : "wonLastGame");
  return t(lost ? "losingStreak" : "winningStreak", length);
}
