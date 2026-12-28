import { useState } from "react";
import { MoveText } from "@/components/MoveText.jsx";
import { isFair, isMissedMate, isPlain, isRepeatedByYourMiss, isSmall, losingMove, toneOf } from "@/game/moments.js";
import { useText } from "@/hooks/useText.js";
import { describeClock, describeMoment, describeOpening, describeSwing, moveName } from "@/text/describe.js";
import "./Moments.css";

const LOSING_TEXTS = { decided: "decidedIt", letGo: "letItGo", lostLead: "lostTheLead", turned: "turnedIt" };

export function Moments({ game, analysis, selected, revealed, onSelect, onTryAgain }) {
  const text = useText();
  const { t, tCount } = text;
  const [showsAll, setShowsAll] = useState(false);
  const { phase, problem } = analysis;
  const moments = analysis.moments.filter((moment) => !isRepeatedByYourMiss(moment, analysis.moments));
  const small = moments.filter(isSmall).length;
  const shown = showsAll ? moments : moments.filter((moment) => !isSmall(moment));
  const opening = describeOpening(text, game, analysis);
  const clock = describeClock(text, game);

  function describe(moment) {
    if (!moment.isTurn)
      return describeMoment(text, game, analysis, moment, { isRevealed: revealed.has(moment.ply) }).join(" ");
    if (game.result === "lost") return t(LOSING_TEXTS[losingMove(analysis.story, moment)]);
    return t(game.result === "drew" && moment.mine ? "letItGo" : "turnedIt");
  }

  return (
    <section className="moments">
      <h2>{t("howItWent")}</h2>
      {opening && <Fact name={t("opening")}>{opening}</Fact>}
      {shown.map((moment) => {
        const isSelected = moment.ply === selected;
        return (
          <button
            key={moment.ply}
            type="button"
            className={["moment", isSelected && "moment--selected", moment.isTurn && "moment--turn"]
              .filter(Boolean)
              .join(" ")}
            aria-pressed={isSelected}
            onClick={() => onSelect(moment)}
          >
            <span className="moment__move">
              <b>{moveName(game, moment.ply)}</b>
              <small>{t(moment.mine ? "you" : "them")}</small>
            </span>
            <span className="moment__text">
              {isSelected ? <MoveText>{describe(moment)}</MoveText> : describe(moment)}
            </span>
            {!isPlain(analysis) && !isFair(moment) && !isMissedMate(moment, analysis) && (
              <span className={`moment__swing ${toneOf(moment)}`}>{describeSwing(text, moment, analysis.level)}</span>
            )}
            <svg className="moment__arrow" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m9 5 7 7-7 7" />
            </svg>
          </button>
        );
      })}
      {phase === "explaining" && <p className="moments__note">{t("explaining")}</p>}
      {phase === "interrupted" && problem === "download" && (
        <p className="moments__note">
          <span>{t("problem_download")}</span>
          <button type="button" className="button button--small" onClick={onTryAgain}>
            {t("tryRequestAgain")}
          </button>
        </p>
      )}
      {small > 0 && (
        <button type="button" className="button button--small moments__more" onClick={() => setShowsAll(!showsAll)}>
          {showsAll ? t("showFewer") : tCount("smallerSlips", small)}
        </button>
      )}
      {clock && <Fact name={t("clock")}>{clock}</Fact>}
    </section>
  );
}

const Fact = ({ name, children }) => (
  <div className="fact">
    <b>{name}</b>
    <span>{children}</span>
  </div>
);
