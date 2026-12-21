import { Link } from "@/components/Link.jsx";
import { useText } from "@/hooks/useText.js";

const ADVICE = {
  clock: "next_clock",
  resign: "next_resign",
  danger: "next_danger",
  threat: "next_threat",
  tactic: "next_captures",
  king: "next_king",
  chance: "next_ownCaptures",
  slide: "next_slide",
  betterMove: "next_betterMove",
};
export const FEWEST_LOST = 3;
export const MOST_SHOWN = 4;

export function Patterns({ patterns, chosen, practice, due, onChoose }) {
  const { t, tCount } = useText();
  const most = Math.max(...patterns.map(({ count }) => count));

  return (
    <section className="patterns">
      <div className="patterns__heading">
        <h2>{t("patterns")}</h2>
        {practice && (
          <span className="patterns__practice">
            {due > 0 && <span>{tCount("practiceDue", due)}</span>}
            <Link className="button button--main" href={practice}>
              {t(chosen ? "practiceThese" : "practice")}
            </Link>
          </span>
        )}
      </div>
      <ul>
        {patterns.slice(0, MOST_SHOWN).map(({ pattern, count }) => (
          <li key={pattern}>
            <button
              type="button"
              className="pattern"
              aria-pressed={chosen === pattern}
              onClick={() => onChoose(chosen === pattern ? null : pattern)}
            >
              <b>{t(`pattern_${pattern}`)}</b>
              <span className="pattern__count">{tCount("patternGames", count)}</span>
              <span className="pattern__bar" aria-hidden="true">
                <span style={{ width: `${(count / most) * 100}%` }} />
              </span>
              <span className="pattern__advice">{t(ADVICE[pattern])}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
