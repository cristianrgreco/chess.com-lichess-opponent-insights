import { moveNumber } from "@insights/board.js";
import { shareRead } from "@insights/progress.js";

const SMALLEST_REPORT = 0.01;
const FEWEST_POSITIONS = 20_000;

export function followAnalysis(onProgress) {
  let last = null;
  return ({ phase, read, total, step = null, movesAhead = null, checking, done, looked }) => {
    if (phase === "complete") onProgress({ ...last, share: 1 });
    if (phase !== "reading") return;
    const share = shareRead({ read, total, step, done });
    const move = step && step !== "check" ? moveNumber(checking[0]) : null;
    const isNews =
      move !== last?.move ||
      movesAhead !== last?.movesAhead ||
      share - last.share >= SMALLEST_REPORT ||
      looked - last.looked >= FEWEST_POSITIONS;
    if (!isNews) return;
    last = { read, total, move, movesAhead, share, looked };
    onProgress(last);
  };
}
