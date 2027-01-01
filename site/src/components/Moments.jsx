import { useState } from "react";
import { Arrow } from "@/components/Arrow.jsx";
import { MoveText } from "@/components/MoveText.jsx";
import { PassingButton } from "@/components/PassingButton.jsx";
import { Sign } from "@/components/Sign.jsx";
import {
  howItTurned,
  isBestMove,
  isFair,
  isMissedMate,
  isPlain,
  isRepeatedByYourMiss,
  isSmall,
  isYourFind,
  toneOf,
} from "@/game/moments.js";
import { useText } from "@/hooks/useText.js";
import { describeMoment, describeOpening, describeSwing, moveName } from "@/text/describe.js";
import "./Moments.css";

const TURNING_TEXTS = { decided: "decidedIt", letGo: "letItGo", lostLead: "lostTheLead", turned: "turnedIt" };

export function Moments({ game, analysis, selected, revealed, onSelect, onTryAgain }) {
  const text = useText();
  const { t, tCount } = text;
  const [showsAll, setShowsAll] = useState(false);
  const { phase, problem } = analysis;
  const moments = analysis.moments.filter((moment) => !isRepeatedByYourMiss(moment, analysis.moments));
  const small = moments.filter(isSmall).length;
  const shown = showsAll ? moments : moments.filter((moment) => !isSmall(moment));
  const opening = describeOpening(text, game, analysis);

  function describe(moment) {
    if (isBestMove(analysis, moment)) return t("yourBest");
    if (!moment.isTurn)
      return describeMoment(text, game, analysis, moment, { isRevealed: revealed.has(moment.ply) }).join(" ");
    return t(TURNING_TEXTS[howItTurned(game, analysis, moment)]);
  }

  return (
    <section className="moments">
      <h2>{t("howItWent")}</h2>
      {opening && <p className="moments__opening">{opening}</p>}
      <div className="moments__list">
        {shown.map((moment) => {
          const isSelected = moment.ply === selected;
          const isYours = isYourFind(game, moment);
          return (
            <button
              key={moment.ply}
              type="button"
              className={[
                "moment",
                isSelected && "moment--selected",
                moment.isTurn && "moment--turn",
                isYours && "moment--found",
              ]
                .filter(Boolean)
                .join(" ")}
              aria-pressed={isSelected}
              onClick={() => onSelect(moment)}
            >
              <span className="moment__move">
                <b>{moveName(game, isYours ? moment.ply + 1 : moment.ply)}</b>
                <small>
                  {t(moment.mine || isYours ? "you" : "them")}{" "}
                  {isYours && <Sign isGood label={isBestMove(analysis, moment) ? null : t("goodMove")} />}
                </small>
              </span>
              <span className="moment__text">
                {isSelected ? <MoveText>{describe(moment)}</MoveText> : describe(moment)}
              </span>
              {!isPlain(analysis) && !isYours && !isFair(moment) && !isMissedMate(moment, analysis) && (
                <span className={`moment__swing ${toneOf(moment)}`}>{describeSwing(text, moment, analysis.level)}</span>
              )}
              <Arrow />
            </button>
          );
        })}
        {phase === "explaining" && <p className="moments__note">{t("explaining")}</p>}
        {phase === "interrupted" && problem === "download" && (
          <p className="moments__note">
            <span>{t("problem_download")}</span>
            <PassingButton className="button button--small" onClick={onTryAgain}>
              {t("tryRequestAgain")}
            </PassingButton>
          </p>
        )}
        {small > 0 && (
          <button type="button" className="moments__more" onClick={() => setShowsAll(!showsAll)}>
            {showsAll ? t("showFewer") : tCount("smallerSlips", small)}
          </button>
        )}
      </div>
    </section>
  );
}
