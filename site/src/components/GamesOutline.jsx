import { Blank } from "@/components/Blank.jsx";
import { PatternsOutline } from "@/components/Patterns.jsx";
import { useText } from "@/hooks/useText.js";

const ROWS = 9;
const RESULTS = [44, 80, 78, 84];
const MENUS = [118, 136];

export function GamesOutline({ mayBeMissing }) {
  const { t } = useText();
  return (
    <>
      <p className="visually-hidden" role="status">
        {t("readingGames")}
      </p>
      <PatternsOutline />
      <div className="games__filters" aria-hidden="true">
        <div className="choices">
          {RESULTS.map((width) => (
            <span key={width} className="blank blank--choice" style={{ width }} />
          ))}
        </div>
        {MENUS.map((width) => (
          <span key={width} className="blank blank--choice" style={{ width }} />
        ))}
      </div>
      <section className="games__group" aria-hidden="true">
        <div className="games__group-heading">
          <h2>
            <Blank>{t("group_today")}</Blank>
          </h2>
          <span>
            <Blank>{t("record", { won: 3, lost: 3 })}</Blank>
          </span>
          {mayBeMissing && (
            <div className="hint">
              <Blank>{t("missingGame")}</Blank>
            </div>
          )}
        </div>
        <ul className="games__list">
          {Array.from({ length: ROWS }, (_, i) => (
            <li key={i}>
              <div className="game-row">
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
