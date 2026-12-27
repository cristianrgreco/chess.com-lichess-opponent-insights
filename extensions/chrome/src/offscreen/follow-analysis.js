import { moveNumber } from "@insights/board.js";

const FIRST_READ = 0.2;
const SMALLEST_REPORT = 0.01;
const FEWEST_POSITIONS = 20_000;

export function followAnalysis(onProgress) {
  let last = null;
  return ({ phase, read, total, step = null, movesAhead = null, checking, done, looked }) => {
    if (phase === "complete") onProgress({ ...last, share: 1 });
    if (phase !== "reading") return;
    const share = step ? FIRST_READ + (1 - FIRST_READ) * done : (FIRST_READ * read) / total;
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
