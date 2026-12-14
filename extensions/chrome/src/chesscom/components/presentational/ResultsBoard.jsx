import { t, tCount } from "@/shared/i18n.js";
import { KNIGHT_SQUARES } from "@/shared/knight.js";
import { RESULT_MESSAGES, RESULTS } from "@/shared/summary.js";

const SQUARES_FROM_THE_TOP = Array.from({ length: 64 }, (_, i) => ({ rank: 7 - Math.floor(i / 8), file: i % 8 }));

export default function ResultsBoard({ summary }) {
  const results = summary ? RESULTS.flatMap((result) => Array(summary[result]).fill(result)) : [];
  const label = summary
    ? RESULTS.map((result) => tCount(RESULT_MESSAGES[result], summary[result])).join(", ")
    : t("loadingBoard");

  return (
    <div className="ca_results_board" role="img" aria-label={label}>
      {SQUARES_FROM_THE_TOP.map(({ rank, file }) => {
        const index = rank * 8 + file;
        const content = summary ? results[index] : KNIGHT_SQUARES[index] && "knight";
        return (
          <i key={index} className={(rank + file) % 2 ? "ca_light" : "ca_dark"}>
            {content && <b className={`ca_square--${content}`} style={{ "--ca-order": rank + file }} />}
          </i>
        );
      })}
    </div>
  );
}
