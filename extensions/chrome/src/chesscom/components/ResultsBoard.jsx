import { t, tCount } from "@/shared/i18n.js";
import { RESULT_MESSAGES, RESULTS } from "@/shared/summary.js";

const SQUARES = Array.from({ length: 64 }, (_, i) => ({ row: Math.floor(i / 8), column: i % 8 }));

export default function ResultsBoard({ summary }) {
  return (
    <div
      className={`ca_board ca_results_board ${summary ? "" : "ca_sweep"}`}
      {...(summary ? describe(summary) : { "aria-hidden": true })}
    >
      {SQUARES.map(({ row, column }, i) => {
        const result = summary?.results[i];
        return (
          <i key={i} className={(row + column) % 2 ? "ca_dark" : "ca_light"}>
            {result && <b className={`ca_square--${result}`} style={{ "--ca-order": row + column }} />}
          </i>
        );
      })}
    </div>
  );
}

const describe = (summary) => ({
  role: "img",
  "aria-label": RESULTS.map((result) => tCount(RESULT_MESSAGES[result], summary[result])).join(", "),
  title: summary.games ? t("eachSquareIsAGame") : undefined,
});
