import { pictureOf } from "@/board/pictures.js";
import { useText } from "@/hooks/useText.js";
import { formatClock } from "@insights/clocks.js";
import "./PlayerRow.css";

export function PlayerRow({ name, fallback, rating, clock = null, ahead = null }) {
  return (
    <div className="player">
      <span className="player__name">
        <b>{name || fallback}</b> {rating}
      </span>
      {ahead && <Material {...ahead} />}
      {clock !== null && <span className="player__clock">{formatClock(clock)}</span>}
    </div>
  );
}

function Material({ pieces, points }) {
  const { t } = useText();
  if (pieces.length === 0) return null;
  return (
    <span className="player__material" title={points > 0 ? t("materialAhead", { points }) : undefined}>
      {pieces.map((piece, i) => (
        <i key={i} data-piece={piece} style={{ "--picture": `url("${pictureOf(piece)}")` }} />
      ))}
      {points > 0 && <b>+{points}</b>}
    </span>
  );
}
