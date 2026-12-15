import { t } from "@/shared/i18n.js";
import { RESULTS } from "@/shared/summary.js";

const SQUARES = 8;

export default function PanelHandle({ open, opponent, summary, failed, onClick }) {
  return (
    <button
      type="button"
      className="ca_chesscom__handle"
      aria-expanded={open}
      aria-label={t(handleMessage(open, failed), opponent)}
      onClick={onClick}
    >
      <HandleSummary summary={summary} failed={failed} />
      <svg className="ca_chesscom__chevron" viewBox="0 0 8 14" width="8" height="14" aria-hidden="true">
        <path
          d="M1 1l6 6-6 6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

function handleMessage(open, failed) {
  if (failed) return open ? "hideFailedInsights" : "showFailedInsights";
  return open ? "hideInsights" : "showInsights";
}

function HandleSummary({ summary, failed }) {
  if (failed) {
    return <b className="ca_chesscom__handle-alert">!</b>;
  }
  if (!summary) {
    return (
      <span className="ca_chesscom__handle-file ca_chesscom__handle-file--waiting">
        {Array.from({ length: SQUARES }, (_, i) => (
          <i key={i} style={{ "--ca-order": i }} />
        ))}
      </span>
    );
  }
  if (summary.games === 0) {
    return null;
  }
  return (
    <span className="ca_chesscom__handle-file">
      {shareOutSquares(summary).map((result, i) => (
        <i key={i} className={`ca_square--${result}`} />
      ))}
    </span>
  );
}

function shareOutSquares(summary) {
  const win = Math.round((summary.win / summary.games) * SQUARES);
  const lose = Math.min(SQUARES - win, Math.round((summary.lose / summary.games) * SQUARES));
  const counts = { win, lose, draw: SQUARES - win - lose };
  return RESULTS.toReversed().flatMap((result) => Array(counts[result]).fill(result));
}
