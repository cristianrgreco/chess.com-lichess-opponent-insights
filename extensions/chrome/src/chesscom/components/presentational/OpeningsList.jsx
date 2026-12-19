import ResultsBar from "@/chesscom/components/presentational/ResultsBar.jsx";
import { t, tCount } from "@/shared/i18n.js";
import { regularOpenings } from "@/shared/summary.js";

const MAX_OPENINGS = 6;

export default function OpeningsList({ summary }) {
  return (
    <section>
      <h2>{t("openings")}</h2>
      <ul className="ca_openings">
        {regularOpenings(summary)
          .slice(0, MAX_OPENINGS)
          .map((opening) => (
            <li key={opening.label} className="ca_openings__opening">
              <span className="ca_openings__name" title={opening.label}>
                {opening.name}
              </span>
              <ResultsBar counts={opening} />
              <em aria-label={tCount("wonOf", opening.win, opening.games)}>
                {opening.win}/{opening.games}
              </em>
            </li>
          ))}
      </ul>
    </section>
  );
}
