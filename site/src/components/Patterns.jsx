import { useLayoutEffect, useRef } from "react";
import { PracticeLink } from "@/components/PracticeLink.jsx";
import { useSeen } from "@/hooks/useSeen.js";
import { useText } from "@/hooks/useText.js";
import "./Patterns.css";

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

export function PatternsOutline() {
  const { t } = useText();
  return (
    <section className="patterns patterns--outline">
      <div className="patterns__heading">
        <h2>{t("patterns")}</h2>
        <span className="blank patterns__blank-button" aria-hidden="true">
          <span className="blank-text">{t("practice")}</span>
        </span>
      </div>
      <ul aria-hidden="true">
        {Array.from({ length: MOST_SHOWN }, (_, i) => (
          <li key={i} className="pattern">
            <b>
              <span className="blank-text">{t("pattern_danger")}</span>
            </b>
            <span className="blank pattern__blank-count" />
            <span className="pattern__bar" />
            <span className="pattern__advice">
              <span className="blank-text">{t("next_danger")}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function keepChosen(patterns, chosen) {
  const most = patterns.slice(0, MOST_SHOWN);
  const picked = patterns.find(({ pattern }) => pattern === chosen);
  return !picked || most.includes(picked) ? most : [...most.slice(0, MOST_SHOWN - 1), picked];
}

export function Patterns({ patterns, points, lost, chosen, canPractise, due, onChoose }) {
  const { t, tCount } = useText();
  const seen = useSeen("seePatterns");
  const row = useRef(null);
  const hasSwiped = useRef(false);
  const costOf = (pattern) => Math.round(points.get(pattern) ?? 0);
  const byCost = patterns.toSorted((a, b) => (a.count === b.count ? costOf(b.pattern) - costOf(a.pattern) : 0));
  const shown = keepChosen(byCost, chosen);
  const order = shown.map(({ pattern }) => pattern).join();
  const keepPlace = () => (hasSwiped.current = true);

  useLayoutEffect(() => {
    if (!hasSwiped.current) row.current.scrollLeft = 0;
  }, [order]);

  return (
    <section className="patterns" ref={seen}>
      <div className="patterns__heading">
        <h2>
          <span>{t("patterns")}</span> <small>{tCount("patternsFrom", lost)}</small>
        </h2>
        {canPractise && (
          <span className="patterns__practice">
            {due > 0 && <span>{tCount("practiceDue", due)}</span>}
            <PracticeLink pattern={chosen} isMain />
          </span>
        )}
      </div>
      <ul ref={row} onPointerDown={keepPlace} onWheel={keepPlace}>
        {shown.map(({ pattern, count }) => (
          <li key={pattern}>
            <button
              type="button"
              className="pattern"
              aria-pressed={chosen === pattern}
              onClick={() => onChoose(chosen === pattern ? null : pattern)}
            >
              <b>{t(`pattern_${pattern}`)}</b>
              <span className="pattern__count">{tCount("patternGames", count)}</span>
              {chosen === pattern && (
                <svg className="pattern__cross" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m6 6 12 12M18 6 6 18" />
                </svg>
              )}
              <span className="pattern__bar" aria-hidden="true">
                <span style={{ width: `${(count / lost) * 100}%` }} />
              </span>
              <span className="pattern__advice">
                {costOf(pattern) > 0 && <b>{t("patternPoints", { points: costOf(pattern) })} </b>}
                {t(ADVICE[pattern])}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
