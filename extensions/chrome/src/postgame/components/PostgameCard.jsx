import { useState } from "react";
import "@/postgame/postgame.css";
import MoveText from "@/postgame/components/MoveText.jsx";
import Position from "@/postgame/components/Position.jsx";
import RatingRequest from "@/postgame/components/RatingRequest.jsx";
import useAnalysisProgress from "@/postgame/hooks/useAnalysisProgress.js";
import { useGliding } from "@site/hooks/useGliding.js";
import { locale, t } from "@/shared/i18n.js";
import { describeCard } from "@/postgame/describe-hook.js";
import { fitsBesideTheBoard } from "@/postgame/fits-beside-the-board.js";

const NOTHING_YET = "\u00a0";
const MILLION = 1_000_000;
const inMillions = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function PostgameCard({ card, site, stacks = "never", isShort = false, onCloseRating = null }) {
  if (card.isReading) return <PostgameOutline isStacked={stacks === "always"} isOpening={card.isOpening} />;
  const { address, isLink } = card;
  const { title, text, button } = describeCard(card);
  const isStacked = stacks === "always" || (stacks === "when-long" && !fitsBesideTheBoard({ title, text }, locale));
  return (
    <div className={`ca_postgame ${isLink ? "ca_postgame--link" : isStacked ? "ca_postgame--stacked" : ""}`}>
      <h2>{title}</h2>
      <Explanation key={address} card={card} site={site} text={text} />
      <a className="ca_button" href={address} target="_blank" rel="noopener" onClick={ignoreSecondOfDoubleClick}>
        <span>{button}</span>
        <svg viewBox="0 0 16 12" width="16" height="12" aria-hidden="true">
          <path
            d="M1 6h13M9.5 1.5 14 6l-4.5 4.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </a>
      {onCloseRating && <RatingRequest isShort={isShort} onClose={onCloseRating} />}
    </div>
  );
}

function ignoreSecondOfDoubleClick(event) {
  if (event.detail > 1) event.preventDefault();
}

function Explanation({ card: { position, side, played, arrow, colours, isLink }, site, text }) {
  const [pointed, setPointed] = useState(null);
  return (
    <div className="ca_postgame__body">
      {!isLink && (
        <Position
          fen={position}
          side={side}
          site={site}
          colours={colours}
          played={played}
          arrow={arrow}
          pointed={pointed?.square}
        />
      )}
      <p>
        <MoveText pointed={pointed} onPoint={setPointed}>
          {text}
        </MoveText>
      </p>
    </div>
  );
}

function PostgameOutline({ isStacked, isOpening }) {
  const progress = useAnalysisProgress();
  return (
    <div className={`ca_postgame ca_postgame--outline ${isStacked ? "ca_postgame--stacked" : ""}`}>
      <h2>{progress?.move ? t("postgameCheckingMove", progress.move) : t("postgameReading")}</h2>
      <div className="ca_postgame__body">
        <span className="ca_position ca_position--blank ca_shine" />
        <p>
          <span className="ca_postgame__progress" aria-hidden="true">
            <span style={{ width: `${Math.round((progress?.share ?? 0) * 100)}%` }} />
          </span>
          <span className="ca_postgame__step">{isOpening ? NOTHING_YET : describeProgress(progress)}</span>
          <span className="ca_postgame__looked" aria-hidden="true">
            {progress?.looked > 0 && <LookedAt looked={progress.looked} />}
          </span>
        </p>
      </div>
      <span className="ca_postgame__blank-button ca_shine" />
    </div>
  );
}

const LookedAt = ({ looked }) => t("postgameLookedAt", inMillions.format(useGliding(looked) / MILLION));

function describeProgress(progress) {
  if (!progress) return t("postgameStarting");
  if (progress.movesAhead) return t("postgameMovesAhead", progress.movesAhead);
  const [read, plies] = [progress.read - 1, progress.total - 1];
  return t("postgameReadingMove", Math.max(1, Math.ceil(read / 2)), Math.ceil(plies / 2));
}
