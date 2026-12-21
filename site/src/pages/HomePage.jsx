import { useState } from "react";
import { Board } from "@/components/Board.jsx";
import { addressOf } from "@/components/GameRow.jsx";
import { Link } from "@/components/Link.jsx";
import { PlayerForm } from "@/components/PlayerForm.jsx";
import { SOURCE_URL, STORE_URL } from "@/config.js";
import { isPlain, toneOf, turnOf } from "@/game/moments.js";
import { markMove } from "@/game/puzzle.js";
import { findWorthALook } from "@/game/worth-a-look.js";
import { keyOf, readHasExtension, readPlayers } from "@/games/saved.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { useLocation } from "@/hooks/useLocation.js";
import { useText } from "@/hooks/useText.js";
import EXAMPLES from "@/pages/examples.json";
import { describeHeadline, describeOpponent, describeResult, describeSwing, moveName } from "@/text/describe.js";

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
        <Examples isKnown={isKnown} />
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

function Examples({ isKnown }) {
  const text = useText();
  const { t, code } = text;
  const { games, storyOf, areStoriesReady } = useLibrary();
  const worth = findWorthALook(games, storyOf);
  if (worth.length > 0) {
    return (
      <section className="home__examples">
        <h2>{t("yourExamples")}</h2>
        <div className="home__boards">
          {worth.map((game) => (
            <OwnGame key={keyOf(game)} game={game} analysis={storyOf(game)} />
          ))}
        </div>
      </section>
    );
  }
  return (
    <section className={`home__examples ${isKnown && !areStoriesReady ? "home__examples--waiting" : ""}`.trim()}>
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

function OwnGame({ game, analysis }) {
  const text = useText();
  const moment = turnOf(analysis);
  const swing = describeSwing(text, moment, analysis.level);
  return (
    <Link className="example" href={addressOf(game)}>
      <Board
        fen={game.positions[moment.ply + 1]}
        isFlipped={game.side === "black"}
        label={moveName(game, moment.ply)}
        site={game.site}
        marks={markMove(game.moves[moment.ply].uci, toneOf(moment))}
      />
      <b>{describeHeadline(text, game, analysis)}</b>
      <span>
        {describeResult(text, game)} {describeOpponent(text, game)}
      </span>
      {swing && <span>{isPlain(analysis) ? swing : `${text.t("chancesWere")} ${swing}`}</span>}
    </Link>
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
