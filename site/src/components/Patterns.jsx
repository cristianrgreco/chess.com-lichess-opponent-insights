import { useLayoutEffect, useRef } from "react";
import { Blank } from "@/components/Blank.jsx";
import { BlankPracticeLink } from "@/components/PracticeLink.jsx";
import { useSeen } from "@/hooks/useSeen.js";
import { useText } from "@/hooks/useText.js";
import { MISTAKE_TIPS } from "@/library/mistake-tips.js";
import "./Patterns.css";

const MOST_SHOWN = 4;

function BlankCount() {
  const { tCount } = useText();
  return (
    <small aria-hidden="true">
      <Blank>{tCount("patternsFrom", 10)}</Blank>
    </small>
  );
}

function RoomForTheTallest() {
  const { t, tCount } = useText();
  const kinds = Object.entries(MISTAKE_TIPS);
  return (
    <li className="patterns__room" aria-hidden="true">
      <b>
        {kinds.map(([pattern]) => (
          <span key={pattern} data-text={t(`pattern_${pattern}`)} />
        ))}
      </b>
      <span className="pattern__count" data-text={tCount("patternGames", 10)} />
      <span className="pattern__advice">
        {kinds.map(([pattern, tip]) => (
          <span key={pattern} data-text={t(tip)} />
        ))}
      </span>
    </li>
  );
}

function BlankCards() {
  const { t } = useText();
  return (
    <ul aria-hidden="true" inert>
      {Array.from({ length: MOST_SHOWN }, (_, i) => (
        <li key={i} className="pattern">
          <b>
            <Blank>{t("pattern_danger")}</Blank>
          </b>
          <span className="blank pattern__bar" />
          <span className="blank pattern__blank-count" />
          <span className="pattern__advice">
            <Blank width="88%" /> <Blank width="46%" />
          </span>
        </li>
      ))}
      <RoomForTheTallest />
    </ul>
  );
}

function keepChosen(patterns, chosen) {
  const most = patterns.slice(0, MOST_SHOWN);
  const picked = patterns.find(({ pattern }) => pattern === chosen);
  return !picked || most.includes(picked) ? most : [...most.slice(0, MOST_SHOWN - 1), picked];
}

export function Patterns({
  isWaiting,
  isStopped = false,
  isEmpty,
  patterns,
  lost,
  chosen,
  due,
  onChoose,
  practiceLink,
  facts = [],
  read = 0,
}) {
  const { t, tCount } = useText();
  return (
    <section className={`patterns ${isEmpty ? "patterns--empty" : ""} ${isStopped ? "patterns--stopped" : ""}`}>
      <div className={`patterns__heading ${due > 0 ? "patterns__heading--due" : ""}`}>
        <h2>
          <span>{t(facts.length > 0 ? "yourPlay" : "patterns")}</span> {isWaiting && <BlankCount />}
          {facts.length > 0 && <small>{tCount("yourPlayIn", read)}</small>}
          {!isWaiting && facts.length === 0 && lost > 0 && <small>{tCount("patternsFrom", lost)}</small>}
        </h2>
        {due > 0 && <span className="patterns__due">{tCount("practiceDue", due)}</span>}
        {practiceLink}
      </div>
      {isWaiting && <BlankCards />}
      {patterns.length > 0 && (
        <Cards
          facts={facts}
          patterns={patterns.filter(
            ({ pattern }) => pattern !== "clock" || !facts.some(({ name }) => name === "onTime"),
          )}
          lost={lost}
          chosen={chosen}
          onChoose={onChoose}
        />
      )}
    </section>
  );
}

export const PatternsOutline = () => <Patterns isWaiting patterns={[]} practiceLink={<BlankPracticeLink />} />;

function Fact({ fact: { name, isGood, count, total, usual }, isChosen, onPress }) {
  const { t, tCount } = useText();
  return (
    <button type="button" className="pattern pattern--fact" aria-pressed={isChosen} onClick={onPress}>
      <b>{t(`fact_${name}`)}</b>
      <span className="pattern__count">{t("factCount", { count, total })}</span>
      {isChosen && <Cross />}
      <span className={`pattern__bar ${isGood ? "pattern__bar--good" : ""}`} aria-hidden="true">
        <span style={{ width: `${(count / total) * 100}%` }} />
        <i style={{ left: `${(usual / total) * 100}%` }} />
      </span>
      <span className="pattern__advice">
        {tCount(`factWhat_${name}`, total)}
        <b>{t("factUsual", { usual, total })}</b>
      </span>
    </button>
  );
}

const Cross = () => (
  <svg className="pattern__cross" viewBox="0 0 24 24" aria-hidden="true">
    <path d="m6 6 12 12M18 6 6 18" />
  </svg>
);

function Cards({ facts, patterns, lost, chosen, onChoose }) {
  const { t, tCount } = useText();
  const seen = useSeen("seePatterns");
  const row = useRef(null);
  const hasSwiped = useRef(false);
  const shown = keepChosen(patterns, chosen);
  const order = shown.map(({ pattern }) => pattern).join();
  const keepPlace = () => (hasSwiped.current = true);
  const showWhole = ({ target }) => {
    if (!target.matches(":focus-visible")) return;
    keepPlace();
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  useLayoutEffect(() => {
    if (!hasSwiped.current) row.current.scrollLeft = 0;
  }, [order]);

  return (
    <div className="patterns__cards" ref={seen}>
      <ul ref={row} onPointerDown={keepPlace} onWheel={keepPlace} onFocus={showWhole}>
        {facts.map((fact) => (
          <li key={fact.name}>
            <Fact
              fact={fact}
              isChosen={chosen === fact.name}
              onPress={() => onChoose(chosen === fact.name ? null : fact.name)}
            />
          </li>
        ))}
        {shown.map(({ pattern, count }) => (
          <li key={pattern}>
            <button
              type="button"
              className="pattern"
              aria-pressed={chosen === pattern}
              onClick={() => onChoose(chosen === pattern ? null : pattern)}
            >
              <b>{t(`pattern_${pattern}`)}</b>
              <span className="pattern__count">
                {tCount(facts.length > 0 ? "patternLosses" : "patternGames", count)}
              </span>
              {chosen === pattern && <Cross />}
              <span className="pattern__bar" aria-hidden="true">
                <span style={{ width: `${(count / lost) * 100}%` }} />
              </span>
              <span className="pattern__advice">{t(MISTAKE_TIPS[pattern])}</span>
            </button>
          </li>
        ))}
        <RoomForTheTallest />
      </ul>
    </div>
  );
}
