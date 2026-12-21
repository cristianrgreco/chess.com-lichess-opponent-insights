import { useState } from "react";
import { Board } from "@/components/Board.jsx";
import { Link } from "@/components/Link.jsx";
import { PlayerForm } from "@/components/PlayerForm.jsx";
import { SOURCE_URL, STORE_URL } from "@/config.js";
import { markMove } from "@/game/puzzle.js";
import { readHasExtension, readPlayers } from "@/games/saved.js";
import { useLocation } from "@/hooks/useLocation.js";
import { useText } from "@/hooks/useText.js";
import EXAMPLES from "@/pages/examples.json";

const PICTURES = import.meta.glob("@extension/store/*/screenshots/{1-chesscom,2-lichess-results}.png", {
  eager: true,
  query: "?url",
  import: "default",
});
const STEPS = ["during", "after", "review"];
const PROMISES = ["fair", "private", "open"];

const pictureOf = (code, name) =>
  Object.entries(PICTURES).find(([path]) => path.includes(`/${code}/`) && path.endsWith(`${name}.png`))?.[1];

export function HomePage() {
  const { t } = useText();
  const [isKnown] = useState(() => Object.values(readPlayers()).some(Boolean));
  const [hasExtension] = useState(readHasExtension);
  const { query } = useLocation();
  const [isChanging, setIsChanging] = useState(() => query.has("change"));

  return (
    <div className="home">
      <div className="home__top">
        <div className="home__intro">
          <h1>{t("tagline")}</h1>
          <p className="home__lead">{t("homeIntro")}</p>
          {isKnown && !isChanging ? (
            <div className="buttons">
              <Link className="button button--main" href="/games">
                {t("showGames")}
              </Link>
              <button type="button" className="button" onClick={() => setIsChanging(true)}>
                {t("changePlayers")}
              </button>
            </div>
          ) : (
            <PlayerForm />
          )}
          <p className="small">{t("homeNote")}</p>
        </div>
        <Examples />
      </div>
      {!hasExtension && <Extension />}
      <section className="home__section">
        <h2>{t("homeTogether")}</h2>
        <ol className="home__columns home__steps">
          {STEPS.map((step) => (
            <li key={step}>
              <h3>{t(`step_${step}Title`)}</h3>
              <p>{t(`step_${step}Text`)}</p>
            </li>
          ))}
        </ol>
      </section>
      <section className="home__section">
        <h2>{t("homePromises")}</h2>
        <ul className="home__columns">
          {PROMISES.map((promise) => (
            <li key={promise}>
              <h3>{t(`promise_${promise}Title`)}</h3>
              <p>
                {t(`promise_${promise}Text`)} {promise === "private" && <Link href="/privacy">{t("privacy")}</Link>}
                {promise === "open" && <a href={SOURCE_URL}>{t("sourceCode")}</a>}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Examples() {
  const { t, code } = useText();
  return (
    <section className="home__examples">
      <h2>{t("examples")}</h2>
      <div className="home__boards">
        {EXAMPLES.map(({ address, fen, move, uci, before, after, isFlipped, headline, outcome }) => (
          <Link key={move} className="example" href={address}>
            <Board
              fen={fen}
              isFlipped={isFlipped}
              label={move}
              site={address.split("/")[1]}
              marks={markMove(uci, after < before ? "bad" : "good")}
            />
            <b>{headline[code]}</b>
            <span>{t(outcome)}</span>
            <span>
              {t("chancesWere")} {t("swing", { before, after })}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function Extension() {
  const { t, code } = useText();
  return (
    <section className="home__section home__extension">
      <div className="home__intro">
        <h2>{t("extensionTitle")}</h2>
        <p className="home__lead">{t("extensionText")}</p>
        <a className="button button--main" href={STORE_URL}>
          {t("getExtension")}
        </a>
        <p className="small">{t("extensionNote")}</p>
      </div>
      <img src={pictureOf(code, "1-chesscom")} alt={t("extensionPicture")} width="1280" height="800" loading="lazy" />
    </section>
  );
}
