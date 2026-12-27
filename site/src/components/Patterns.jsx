import { Link } from "@/components/Link.jsx";
import { useSeen } from "@/hooks/useSeen.js";
import { useText } from "@/hooks/useText.js";
import "./Patterns.css";

const ADVICE = {
  clock: "next_clock",
  resign: "next_resign",
  danger: "next_danger",
  threat: "next_threat",
  tactic: "next_captures",
  king: "next_king",
  mate: "next_checks",
  chance: "next_ownCaptures",
  slide: "next_slide",
  betterMove: "next_betterMove",
};
const MOST_SHOWN = 4;
const ARROW = "m9 5 7 7-7 7";
const CROSS = "m6 6 12 12M18 6 6 18";

export function Patterns({ patterns, lost, chosen, practice, due, onChoose }) {
  const { t, tCount } = useText();
  const seen = useSeen("seePatterns");

  return (
    <section className="patterns" ref={seen}>
      <div className="patterns__heading">
        <h2>
          <span>{t("patterns")}</span> <small>{tCount("patternsFrom", lost)}</small>
        </h2>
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
              <svg className="pattern__sign" viewBox="0 0 24 24" aria-hidden="true">
                <path d={chosen === pattern ? CROSS : ARROW} />
              </svg>
              <span className="pattern__bar" aria-hidden="true">
                <span style={{ width: `${(count / lost) * 100}%` }} />
              </span>
              <span className="pattern__advice">{t(ADVICE[pattern])}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
