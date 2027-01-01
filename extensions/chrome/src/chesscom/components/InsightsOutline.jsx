import EndingsHeading from "@/chesscom/components/EndingsHeading.jsx";
import FittedOpenings from "@/chesscom/components/FittedOpenings.jsx";
import ResultsBoard from "@/chesscom/components/ResultsBoard.jsx";
import Blank from "@/shared/components/Blank.jsx";
import Facts from "@/shared/components/Facts.jsx";
import LookingUp from "@/shared/components/LookingUp.jsx";
import ScoreOutline from "@/shared/components/ScoreOutline.jsx";
import { t } from "@/shared/i18n.js";
import { ENDING_NAMES, USUAL_CLOCK_HEIGHTS } from "@/shared/summary.js";

const INSIGHT_WIDTHS = [
  { text: 128, detail: 70 },
  { text: 150, detail: 58 },
  { text: 112, detail: 64 },
];
const OPENINGS = [
  { name: 122, variations: [104] },
  { name: 84, variations: [76, 92] },
  { name: 136, variations: [118] },
  { name: 102, variations: [] },
  { name: 92, variations: [] },
];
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
          <p key={text} className="ca_insight" aria-hidden="true">
            <i className="ca_blank ca_blank--icon ca_shine" />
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
        <FittedOpenings openings={OPENINGS}>
          {({ name, variations }) => (
            <li key={name} className="ca_openings__opening">
              <span className="ca_openings__name">
                <Blank width={name} />
              </span>
              <span className="ca_bar ca_bar--share ca_shine" />
              <em>
                <Blank width={VALUE_WIDTH} />
              </em>
              {variations.length > 0 && (
                <span className="ca_variations">
                  {variations.map((width) => (
                    <Blank key={width} width={width} />
                  ))}
                </span>
              )}
            </li>
          )}
        </FittedOpenings>
      </section>
      <section aria-hidden="true">
        <EndingsHeading />
        <ul className="ca_endings">
          {ENDING_NAMES.map(({ key, label }) => (
            <li key={key} className="ca_endings__ending">
              <em>
                <Blank width={VALUE_WIDTH} />
              </em>
              <span className="ca_bar ca_bar--share ca_shine" />
              <span>{label}</span>
              <span className="ca_bar ca_bar--share ca_shine" />
              <em>
                <Blank width={VALUE_WIDTH} />
              </em>
            </li>
          ))}
        </ul>
      </section>
      <section aria-hidden="true">
        <h2>{t("timePerMove")}</h2>
        <div className="ca_clock ca_clock--blank">
          {USUAL_CLOCK_HEIGHTS.map((height, i) => (
            <span key={i} className="ca_clock__column">
              <i className="ca_shine" style={{ "--ca-height": height }} />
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
