import { countPatterns } from "@/game/patterns.js";
import { useText } from "@/hooks/useText.js";

const ADVICE = {
  clock: "next_clock",
  resign: "next_resign",
  danger: "next_danger",
  threat: "next_threat",
  tactic: "next_captures",
  king: "next_king",
  chance: "next_ownCaptures",
};
export const FEWEST_LOST = 3;

export function Patterns({ total, lookThrough, chosen, onChoose }) {
  const { t, tCount } = useText();
  const { stories, unread, progress, start, stop } = lookThrough;
  if (total < FEWEST_LOST) return null;
  const patterns = countPatterns(stories.values());
  const most = patterns[0]?.count;
  const isReading = progress && !progress.hasFailed;

  return (
    <section className="patterns">
      <h2>{t("patterns")}</h2>
      {patterns.length === 0 && !isReading && <p>{tCount("patternsIntro", total)}</p>}
      {patterns.length > 0 && (
        <ul>
          {patterns.map(({ pattern, count }) => (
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
                {ADVICE[pattern] && <span className="pattern__advice">{t(ADVICE[pattern])}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {progress?.hasFailed && <p>{t("problem_engine")}</p>}
      {isReading && (
        <div className="patterns__progress" role="status">
          <span>{t("patternsReading", { number: progress.read + 1, total: progress.total })}</span>
          <progress max={progress.total} value={progress.read} aria-label={t("patterns")} />
          <button type="button" className="button" onClick={stop}>
            {t("patternsStop")}
          </button>
        </div>
      )}
      {!isReading && unread > 0 && (
        <button type="button" className={`button ${patterns.length ? "" : "button--main"}`} onClick={start}>
          {patterns.length ? tCount("patternsMore", unread) : t("patternsStart")}
        </button>
      )}
    </section>
  );
}
