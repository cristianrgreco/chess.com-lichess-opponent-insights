import { MOST_SHOWN } from "@/components/Patterns.jsx";
import { useText } from "@/hooks/useText.js";

const ROWS = 9;
const CHOICES = { result: [44, 80, 78], speed: [52, 84, 78, 84] };

const Blank = ({ width }) => <span className="blank" style={{ width, height: "0.8em" }} />;

export function PatternsOutline() {
  const { t } = useText();
  return (
    <section className="patterns" aria-hidden="true">
      <div className="patterns__heading">
        <h2>{t("patterns")}</h2>
        <span className="blank sweep" style={{ width: 188, height: 44 }} />
      </div>
      <ul className="sweep">
        {Array.from({ length: MOST_SHOWN }, (_, i) => (
          <li key={i}>
            <div className="pattern">
              <b>
                <Blank width={`${110 + ((i * 37) % 60)}px`} />
              </b>
              <span className="pattern__count">
                <Blank width="48px" />
              </span>
              <span className="pattern__bar" />
              <span className="pattern__advice">
                <Blank width="100%" />
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function GamesOutline() {
  const { t } = useText();
  return (
    <>
      <p className="visually-hidden" role="status">
        {t("readingGames")}
      </p>
      <PatternsOutline />
      <div className="games__filters sweep" aria-hidden="true">
        {Object.entries(CHOICES).map(([filter, widths]) => (
          <div key={filter} className="choices">
            <span className="choices__label">{t(`filter_${filter}`)}</span>
            {widths.map((width, i) => (
              <span key={i} className="blank blank--choice" style={{ width }} />
            ))}
          </div>
        ))}
      </div>
      <section className="games__group" aria-hidden="true">
        <div className="games__group-heading sweep">
          <h2>
            <span className="blank-text">{t("group_today")}</span>
          </h2>
          <span>
            <span className="blank-text">{t("record", { won: 3, lost: 3 })}</span>
          </span>
        </div>
        <ul className="games__list">
          {Array.from({ length: ROWS }, (_, i) => (
            <li key={i}>
              <div className="game-row sweep">
                <span className="blank blank--board" />
                <span className="game-row__text">
                  <b>
                    <Blank width={`${150 + ((i * 47) % 90)}px`} />
                  </b>
                  <span>
                    <Blank width={`${190 + ((i * 29) % 60)}px`} />
                  </span>
                </span>
                <span className="game-row__why">
                  <Blank width={`${62 + ((i * 17) % 34)}%`} />
                </span>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
