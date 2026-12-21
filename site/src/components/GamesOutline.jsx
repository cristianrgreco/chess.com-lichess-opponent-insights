import { useText } from "@/hooks/useText.js";

const ROWS = 9;
const CHOICES = { result: [44, 80, 78], speed: [52, 84, 78, 84] };

const Blank = ({ width }) => <span className="blank" style={{ width, height: "0.8em" }} />;

export function PatternsOutline() {
  const { t } = useText();
  return (
    <section className="patterns">
      <div className="patterns__heading">
        <h2>{t("patterns")}</h2>
      </div>
      <p className="patterns__pending">{t("patternsPending")}</p>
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
