import { formatClock } from "@/text/describe.js";

export function PlayerRow({ name, fallback, rating, clock }) {
  return (
    <div className="player">
      <span className="player__name">
        <b>{name || fallback}</b> {rating}
      </span>
      {clock !== null && <span className="player__clock">{formatClock(clock)}</span>}
    </div>
  );
}
