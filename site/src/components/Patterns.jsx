import { useLayoutEffect, useRef, useState } from "react";
import { Blank } from "@/components/Blank.jsx";
import { BlankPracticeLink } from "@/components/PracticeLink.jsx";
import { useSeen, useSeenOnce } from "@/hooks/useSeen.js";
import { useText } from "@/hooks/useText.js";
import { FACT_NAMES } from "@/library/level.js";
import { MISTAKE_TIPS } from "@/library/mistake-tips.js";
import { HASTY } from "@/library/patterns.js";
import "./Patterns.css";

const MOST_SHOWN = 4;
const MOST_FACTS = 2;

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

function RoomForTheAverage() {
  const { t } = useText();
  const count = t("factCount", { count: 10, total: 10 });
  return (
    <li className="patterns__room" aria-hidden="true">
      <b>
        {FACT_NAMES.map((name) => (
          <span key={name} data-text={t(`fact_${name}`)} />
        ))}
      </b>
      <span className="pattern__measures">
        <span data-text={t("factYou")} />
        <Bar />
        <span className="pattern__count" data-text={count} />
        <span className="pattern__average" data-text={t("factAverage")} />
        <Bar isAverage />
        <span className="pattern__average pattern__of" data-text={count} />
      </span>
      <span className="pattern__advice">
        {FACT_NAMES.map((name) => (
          <span key={name} data-text={t(`factWhat_${name}`)} />
        ))}
      </span>
    </li>
  );
}

const blankCards = (t) =>
  Array.from({ length: MOST_SHOWN }, (_, i) => (
    <li key={`blank ${i}`} className="pattern" aria-hidden="true" inert>
      <b>
        <Blank>{t("pattern_danger")}</Blank>
      </b>
      <span className="blank pattern__bar" />
      <span className="blank pattern__blank-count" />
      <span className="pattern__advice">
        <Blank width="88%" /> <Blank width="46%" />
      </span>
    </li>
  ));

function keepChosen(patterns, chosen) {
  const most = patterns.slice(0, MOST_SHOWN);
  const picked = patterns.find(({ pattern }) => pattern === chosen);
  return !picked || most.includes(picked) ? most : [...most.slice(0, MOST_SHOWN - 1), picked];
}

function keepPicked(facts, chosen) {
  const most = facts.slice(0, MOST_FACTS);
  const picked = facts.find(({ name }) => name === chosen);
  return !picked || most.includes(picked) ? most : [...most.slice(0, MOST_FACTS - 1), picked];
}

export function Patterns({
  isWaiting,
  isStopped = false,
  isEmpty,
  facts: allFacts = [],
  startsWithFacts = false,
  patterns,
  lost,
  gamesChosen,
  chosen,
  due,
  onChoose,
  practiceLink,
}) {
  const { t, tCount } = useText();
  const facts = keepPicked(allFacts, chosen);
  const hasFacts = facts.length > 0;
  return (
    <section className={`patterns ${isEmpty ? "patterns--empty" : ""} ${isStopped ? "patterns--stopped" : ""}`}>
      <div className={`patterns__heading ${due > 0 ? "patterns__heading--due" : ""}`}>
        <h2>
          <span>{t(startsWithFacts ? "yourPlay" : "patterns")}</span> {isWaiting && !startsWithFacts && <BlankCount />}
          {!isWaiting && !startsWithFacts && lost > 0 && <small>{tCount("patternsFrom", lost)}</small>}
        </h2>
        {due > 0 && <span className="patterns__due">{tCount("practiceDue", due)}</span>}
        {practiceLink}
      </div>
      {(isWaiting || hasFacts || patterns.length > 0) && (
        <Cards
          isWaiting={isWaiting}
          facts={facts}
          startsWithFacts={startsWithFacts}
          patterns={patterns}
          lost={lost}
          gamesChosen={gamesChosen}
          chosen={chosen}
          onChoose={onChoose}
        />
      )}
    </section>
  );
}

export const PatternsOutline = () => <Patterns isWaiting patterns={[]} practiceLink={<BlankPracticeLink />} />;

function Bar({ count = 0, total = 0, isAverage = false }) {
  return (
    <span className={`pattern__bar ${isAverage ? "pattern__average" : ""}`} aria-hidden="true">
      <span style={{ width: `${(count / Math.max(1, total)) * 100}%` }} />
    </span>
  );
}

function Fact({ fact: { name, count, total, usual, isCounting = false }, isChosen, onPress }) {
  const { t } = useText();
  const say = (count) => (isCounting ? <Blank width="3rem" /> : t("factCount", { count, total }));
  return (
    <button type="button" className="pattern" aria-pressed={isChosen} onClick={onPress}>
      <b>{t(`fact_${name}`)}</b>{" "}
      <span className="pattern__measures">
        <span>{t("factYou")}</span> <Bar count={count} total={total} />
        <span className="pattern__count">{say(count)}</span> {isChosen && <Cross />}
        <span className="pattern__average">{t("factAverage")}</span> <Bar count={usual} total={total} isAverage />
        <span className="pattern__average pattern__of">{say(usual)}</span>
      </span>{" "}
      <span className="pattern__advice">{t(`factWhat_${name}`)}</span>
    </button>
  );
}

const Cross = () => (
  <svg className="pattern__cross" viewBox="0 0 24 24" aria-hidden="true">
    <path d="m6 6 12 12M18 6 6 18" />
  </svg>
);

function showPressed(row) {
  row.scrollLeft = 0;
  const pressed = row.querySelector('[aria-pressed="true"]');
  if (!pressed) return;
  const margin = parseFloat(getComputedStyle(row).scrollPaddingInlineEnd) || 0;
  const hidden = pressed.getBoundingClientRect().right + margin - row.getBoundingClientRect().right;
  row.scrollLeft = Math.max(0, hidden);
}

const SAYS_THE_SAME = { onTime: "clock", rushed: HASTY };
const saysSameAs = ({ name }, pattern) => SAYS_THE_SAME[name] === pattern;

function Cards({ isWaiting, facts, startsWithFacts, patterns, lost, gamesChosen, chosen, onChoose }) {
  const { t, tCount } = useText();
  const seen = useSeen("seePatterns");
  const averageSeen = useSeenOnce("seeAverage");
  const hastySeen = useSeenOnce("seeHasty");
  const row = useRef(null);
  const hasSwiped = useRef(false);
  const [known, setKnown] = useState({});
  const shownBefore = known[gamesChosen] ?? [];
  const isTold = (pattern) => facts.some((fact) => saysSameAs(fact, pattern));
  const shown = keepChosen(patterns, chosen).filter(
    ({ pattern }) => pattern === chosen || shownBefore.includes(pattern) || !isTold(pattern),
  );
  const isNew = ({ pattern }) => !shownBefore.includes(pattern);
  if (shown.some(isNew)) {
    setKnown({ ...known, [gamesChosen]: [...shownBefore, ...shown.filter(isNew).map(({ pattern }) => pattern)] });
  }
  const order = [...facts.map(({ name }) => name), ...shown.map(({ pattern }) => pattern)].join();
  const isBlank = isWaiting && facts.length === 0;
  const press = (name) => onChoose(chosen === name ? null : name);
  const compare = (fact) => (
    <li key={fact.name} ref={averageSeen}>
      <Fact fact={fact} isChosen={chosen === fact.name} onPress={() => press(fact.name)} />
    </li>
  );
  const keepPlace = () => (hasSwiped.current = true);
  const showWhole = ({ target }) => {
    if (!target.matches(":focus-visible")) return;
    keepPlace();
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  useLayoutEffect(() => {
    if (!hasSwiped.current) showPressed(row.current);
  }, [order]);

  return (
    <div className="patterns__cards" ref={isBlank ? null : seen}>
      <ul
        ref={row}
        aria-hidden={isBlank || undefined}
        inert={isBlank}
        onPointerDown={keepPlace}
        onWheel={keepPlace}
        onFocus={showWhole}
      >
        {facts.filter(({ isLate }) => !isLate).map(compare)}
        {shown.map(({ pattern, count }) => (
          <li key={pattern} ref={pattern === HASTY ? hastySeen : null}>
            <button type="button" className="pattern" aria-pressed={chosen === pattern} onClick={() => press(pattern)}>
              <b>{t(`pattern_${pattern}`)}</b>
              <span className="pattern__count">
                {tCount(startsWithFacts ? "patternLosses" : "patternGames", count)}
              </span>
              {chosen === pattern && <Cross />}
              <span className="pattern__bar" aria-hidden="true">
                <span style={{ width: `${(count / lost) * 100}%` }} />
              </span>
              <span className="pattern__advice">{t(MISTAKE_TIPS[pattern])}</span>
            </button>
          </li>
        ))}
        {isWaiting && blankCards(t)}
        {facts.filter(({ isLate }) => isLate).map(compare)}
        <RoomForTheTallest />
        <RoomForTheAverage />
      </ul>
    </div>
  );
}
