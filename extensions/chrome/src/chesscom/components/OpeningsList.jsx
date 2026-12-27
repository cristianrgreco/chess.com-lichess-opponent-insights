import FittedOpenings from "@/chesscom/components/FittedOpenings.jsx";
import ResultsBar from "@/chesscom/components/ResultsBar.jsx";
import Variations from "@/shared/components/Variations.jsx";
import { t, tCount } from "@/shared/i18n.js";
import { regularOpenings } from "@/shared/summary.js";

export default function OpeningsList({ summary }) {
  return (
    <section>
      <h2>{t("openings")}</h2>
      <FittedOpenings openings={regularOpenings(summary)}>
        {({ name, variations, ...counts }) => (
          <li key={name} className="ca_openings__opening">
            <span className="ca_openings__name" title={name}>
              {name}
            </span>
            <ResultsBar counts={counts} />
            <em aria-label={tCount("wonOf", counts.win, counts.games)}>
              {counts.win}/{counts.games}
            </em>
            {variations.length > 0 && <Variations variations={variations} />}
          </li>
        )}
      </FittedOpenings>
    </section>
  );
}
