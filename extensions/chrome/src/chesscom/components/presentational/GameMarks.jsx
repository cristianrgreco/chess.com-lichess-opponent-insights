import { RESULTS } from "@/shared/summary.js";

const LAST_STAGGERED_MARK = 14;

export default function GameMarks({ counts }) {
  const marks = RESULTS.flatMap((result) => Array(counts[result] ?? 0).fill(result));
  return (
    <span className="ca_marks" aria-hidden="true">
      {marks.map((result, i) => (
        <i key={i} className={`ca_square--${result}`} style={{ "--ca-order": Math.min(i, LAST_STAGGERED_MARK) }} />
      ))}
    </span>
  );
}
