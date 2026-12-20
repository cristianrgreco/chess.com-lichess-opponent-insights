import ResultsBoard from "@/chesscom/components/presentational/ResultsBoard.jsx";
import { Blank, CLOCK_COLUMNS, ENDING_NAMES, Facts, LookingUp, ScoreOutline, t } from "@/shared";

const INSIGHT_WIDTHS = [
  { text: 128, detail: 70 },
  { text: 150, detail: 58 },
  { text: 112, detail: 64 },
];
const OPENING_WIDTHS = [136, 84, 158, 102, 122, 92];
const VALUE_WIDTH = 24;

export default function InsightsOutline({ opponentColour }) {
  return (
    <div className="ca_chesscom__insights">
      <section className="ca_chesscom__results">
        <ResultsBoard summary={null} />
        <ScoreOutline opponentColour={opponentColour} />
      </section>
      <Facts summary={null} waiting />
      <section>
        <h2>{t("standsOut")}</h2>
        <LookingUp />
        {INSIGHT_WIDTHS.map(({ text, detail }) => (
          <p key={text} className="ca_insight ca_sweep" aria-hidden="true">
            <i className="ca_blank ca_blank--icon" />
            <b>
              <Blank width={text} />
            </b>
            <span>
              <Blank width={detail} />
            </span>
          </p>
        ))}
      </section>
      <section aria-hidden="true">
        <h2>{t("openings")}</h2>
        <ul className="ca_openings ca_sweep">
          {OPENING_WIDTHS.map((width) => (
            <li key={width} className="ca_openings__opening">
              <span className="ca_openings__name">
                <Blank width={width} />
              </span>
              <span className="ca_bar ca_bar--share" />
              <em>
                <Blank width={VALUE_WIDTH} />
              </em>
            </li>
          ))}
        </ul>
      </section>
      <section aria-hidden="true">
        <h2>{t("howGamesEnd")}</h2>
        <ul className="ca_endings">
          {ENDING_NAMES.map(({ key, label }) => (
            <li key={key} className="ca_endings__ending">
              <em>
                <Blank width={VALUE_WIDTH} />
              </em>
              <span className="ca_bar ca_bar--share ca_sweep" />
              <span>{label}</span>
              <span className="ca_bar ca_bar--share ca_sweep" />
              <em>
                <Blank width={VALUE_WIDTH} />
              </em>
            </li>
          ))}
        </ul>
      </section>
      <section aria-hidden="true">
        <h2>{t("timePerMove")}</h2>
        <div className="ca_clock ca_clock--blank ca_sweep">
          {Array.from({ length: CLOCK_COLUMNS }, (_, i) => (
            <span key={i} className="ca_clock__column">
              <i />
            </span>
          ))}
        </div>
        <p className="ca_clock__axis">
          <span>
            <Blank width={46} />
          </span>
          <span>0:00</span>
        </p>
      </section>
    </div>
  );
}
