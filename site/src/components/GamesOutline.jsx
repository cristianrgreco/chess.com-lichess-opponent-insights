import { useText } from "@/hooks/useText.js";

const ROWS = 12;
const TYPICAL_LOSSES = 14;
const CHOICES = { result: [44, 80, 78], speed: [52, 84, 78, 84] };

const Blank = ({ width, height = "0.8em" }) => <span className="blank" style={{ width, height }} />;

export function PatternsOutline() {
  const { t, tCount } = useText();
  return (
    <section className="patterns" aria-hidden="true">
      <h2>{t("patterns")}</h2>
      <p className="sweep">
        <span className="blank-text">{tCount("patternsIntro", TYPICAL_LOSSES)}</span>
      </p>
      <span className="blank sweep" style={{ width: 155, height: 44 }} />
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
      <ul className="games__list" aria-hidden="true">
        {Array.from({ length: ROWS }, (_, i) => (
          <li key={i}>
            <div className="game-row sweep">
              <span className="blank blank--board" />
              <span className="game-row__text">
                <span className="game-row__result">
                  <Blank width={`${88 + ((i * 29) % 44)}px`} />
                </span>
                <b>
                  <Blank width={`${120 + ((i * 47) % 70)}px`} />
                </b>
                <small>
                  <Blank width="190px" />
                </small>
              </span>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
