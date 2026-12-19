import { RESULTS } from "@/shared/summary.js";

export default function ResultsBar({ counts }) {
  return (
    <span className="ca_bar ca_bar--results" aria-hidden="true">
      {RESULTS.filter((result) => counts[result] > 0).map((result) => (
        <i key={result} className={`ca_square--${result}`} style={{ flexGrow: counts[result] }} />
      ))}
    </span>
  );
}
