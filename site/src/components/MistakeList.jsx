import { Arrow } from "@/components/Arrow.jsx";
import { Link } from "@/components/Link.jsx";
import { useText } from "@/hooks/useText.js";
import { countPatterns } from "@/library/patterns.js";
import "./MistakeList.css";

const ADVICE = {
  clock: "next_clock",
  resign: "next_resign",
  danger: "next_danger",
  threat: "next_threat",
  tactic: "next_theirForcing",
  king: "next_king",
  mate: "next_kingSafety",
  chance: "next_yourForcing",
  slide: "next_slide",
  betterMove: "next_betterMove",
};
const MOST_SHOWN = 4;

export function MistakeList({ games, storyOf, filters }) {
  const { t, tCount } = useText();
  const lost = games
    .filter(({ result }) => result === "lost")
    .map(storyOf)
    .filter(Boolean);
  const patterns = countPatterns(lost).slice(0, MOST_SHOWN);
  if (patterns.length === 0) return null;
  return (
    <section className="mistake-list">
      <h2>
        {t("whatCosts")} <small>{tCount("patternsFrom", lost.length)}</small>
      </h2>
      <ul>
        {patterns.map(({ pattern, count }, i) => (
          <li key={pattern}>
            <Link href={`/games?${new URLSearchParams({ ...filters, result: "lost", pattern })}`}>
              <b>{t(`pattern_${pattern}`)}</b>
              <span className="mistake-list__count">{tCount("patternGames", count)}</span>
              <Arrow />
              {i === 0 && <span className="mistake-list__advice">{t(ADVICE[pattern])}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
