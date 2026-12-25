import "@/postgame/postgame.css";
import Position from "@/postgame/components/Position.jsx";
import RatingRequest from "@/postgame/components/RatingRequest.jsx";
import useAnalysisProgress from "@/postgame/hooks/useAnalysisProgress.js";
import { locale, t } from "@/shared/i18n.js";
import { describeCard } from "@/postgame/describe-hook.js";
import { fitsBesideTheBoard } from "@/postgame/fits-beside-the-board.js";

export default function PostgameCard({ card, site, stacks = "never", isShort = false, onCloseRating = null }) {
  if (card.isReading) return <PostgameOutline isStacked={stacks === "always"} />;
  const { position, side, played, arrow, address, colours, isLink } = card;
  const { title, text, button } = describeCard(card);
  const isStacked = stacks === "always" || (stacks === "when-long" && !fitsBesideTheBoard({ title, text }, locale));
  return (
    <div className={`ca_postgame ${isLink ? "ca_postgame--link" : isStacked ? "ca_postgame--stacked" : ""}`}>
      <h2>{title}</h2>
      <div className="ca_postgame__body">
        {!isLink && <Position fen={position} side={side} site={site} colours={colours} played={played} arrow={arrow} />}
        <p>{text}</p>
      </div>
      <a className="ca_button" href={address} target="_blank" rel="noopener">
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

function PostgameOutline({ isStacked }) {
  const progress = useAnalysisProgress();
  const share = progress?.isExplaining ? 1 : progress ? progress.read / progress.total : 0;
  return (
    <div className={`ca_postgame ca_postgame--outline ${isStacked ? "ca_postgame--stacked" : ""}`} role="status">
      <h2>{t("postgameReading")}</h2>
      <div className="ca_postgame__body">
        <span className="ca_position ca_position--blank ca_sweep" />
        <p>
          <span className="ca_postgame__step">{describeProgress(progress)}</span>
          <span className="ca_postgame__progress" aria-hidden="true">
            <span style={{ width: `${Math.round(share * 100)}%` }} />
          </span>
        </p>
      </div>
      <span className="ca_button ca_button--blank ca_sweep" />
    </div>
  );
}

function describeProgress(progress) {
  if (!progress) return t("postgameStarting");
  if (progress.isExplaining) return t("postgameExplaining");
  const move = Math.max(1, Math.ceil(progress.read / 2));
  return t("postgameReadingMove", move, Math.ceil(progress.total / 2));
}
