import { useLayoutEffect, useRef } from "react";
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

function Heading({ count, children }) {
  const { t } = useText();
  return (
    <div className="patterns__heading">
      <h2>
        <span>{t("patterns")}</span> {count}
      </h2>
      {children}
    </div>
  );
}

function BlankCount() {
  const { tCount } = useText();
  return (
    <small aria-hidden="true">
      <span className="blank-text">{tCount("patternsFrom", 10)}</span>
    </small>
  );
}

function BlankCards() {
  const { t } = useText();
  return (
    <ul className="patterns__blank-cards" aria-hidden="true">
      {Array.from({ length: MOST_SHOWN }, (_, i) => (
        <li key={i} className="pattern">
          <b>
            <span className="blank-text">{t("pattern_danger")}</span>
          </b>
          <span className="pattern__bar" />
          <span className="blank pattern__blank-count" />
          <span className="pattern__advice">
            <span className="blank-text">{t("next_danger")}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function PatternsOutline() {
  const { t } = useText();
  return (
    <section className="patterns">
      <Heading count={<BlankCount />}>
        <span className="blank patterns__blank-button" aria-hidden="true">
          <span className="blank-text">{t("practice")}</span>
        </span>
      </Heading>
      <BlankCards />
    </section>
  );
}

function keepChosen(patterns, chosen) {
  const most = patterns.slice(0, MOST_SHOWN);
  const picked = patterns.find(({ pattern }) => pattern === chosen);
  return !picked || most.includes(picked) ? most : [...most.slice(0, MOST_SHOWN - 1), picked];
}

export function Patterns({ isWaiting, patterns, lost, chosen, due, onChoose, practiceLink }) {
  const { tCount } = useText();
  return (
    <section className="patterns">
      <Heading count={isWaiting ? <BlankCount /> : lost > 0 && <small>{tCount("patternsFrom", lost)}</small>}>
        <span className="patterns__practice">
          {due > 0 && <span>{tCount("practiceDue", due)}</span>}
          {practiceLink}
        </span>
      </Heading>
      {isWaiting && <BlankCards />}
      {patterns.length > 0 && <Cards patterns={patterns} lost={lost} chosen={chosen} onChoose={onChoose} />}
    </section>
  );
}

function Cards({ patterns, lost, chosen, onChoose }) {
  const { t, tCount } = useText();
  const seen = useSeen("seePatterns");
  const row = useRef(null);
  const hasSwiped = useRef(false);
  const shown = keepChosen(patterns, chosen);
  const order = shown.map(({ pattern }) => pattern).join();
  const keepPlace = () => (hasSwiped.current = true);
  const showWhole = ({ target }) => {
    if (target.matches(":focus-visible")) target.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  useLayoutEffect(() => {
    if (!hasSwiped.current) row.current.scrollLeft = 0;
  }, [order]);

  return (
    <div className="patterns__cards" ref={seen}>
      <ul ref={row} onPointerDown={keepPlace} onWheel={keepPlace} onFocus={showWhole}>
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
              <span className="pattern__advice">{t(ADVICE[pattern])}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
