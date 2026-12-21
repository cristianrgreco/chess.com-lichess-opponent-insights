import { useState } from "react";
import { Board } from "@/components/Board.jsx";
import { addressOf } from "@/components/GameRow.jsx";
import { Link } from "@/components/Link.jsx";
import { PlayerForm } from "@/components/PlayerForm.jsx";
import { SOURCE_URL, STORE_URL } from "@/config.js";
import { arrowOf, isPlain, toneOf, turnOf } from "@/game/moments.js";
import { markMove } from "@/game/puzzle.js";
import { findWorthALook } from "@/game/worth-a-look.js";
import { keyOf, readHasExtension, readPlayers } from "@/games/saved.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { useLocation } from "@/hooks/useLocation.js";
import { useText } from "@/hooks/useText.js";
import EXAMPLES from "@/pages/examples.json";
import {
  describeHeadline,
  describeOpponent,
  describeReason,
  describeResult,
  describeSwing,
  moveName,
} from "@/text/describe.js";

const PICTURES = import.meta.glob("@extension/readme/chesscom-*.png", {
  eager: true,
  query: "?url",
  import: "default",
});
const STEPS = ["during", "after", "review"];
const PROMISES = ["fair", "private", "open"];

const pictureOf = (code) => Object.entries(PICTURES).find(([path]) => path.endsWith(`-${code}.png`))?.[1];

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
  const isWaiting = isKnown && !areStoriesReady;

  return (
    <section className={`home__examples ${isWaiting ? "home__examples--waiting" : ""}`.trim()}>
      <h2>{t(worth.length > 0 ? "yourExamples" : "examples")}</h2>
      <div className="home__boards">
        {worth.length > 0
          ? worth.map((game, i) => (
              <Example key={keyOf(game)} isMain={i === 0} {...describeOwn(text, game, storyOf(game))} />
            ))
          : EXAMPLES.map(({ address, headline, why, outcome, before, after, ...example }, i) => (
              <Example
                key={address}
                {...example}
                isMain={i === 0}
                href={address}
                site={address.split("/")[1]}
                isGood={after > before}
                headline={headline[code]}
                why={why[code]}
                outcome={t(outcome)}
                swing={`${t("chancesWere")} ${t("swing", { before, after })}`}
              />
            ))}
      </div>
    </section>
  );
}

function describeOwn(text, game, analysis) {
  const moment = turnOf(analysis);
  const swing = describeSwing(text, moment, analysis.level);
  return {
    href: addressOf(game),
    site: game.site,
    fen: game.positions[moment.ply + 1],
    isFlipped: game.side === "black",
    move: moveName(game, moment.ply),
    uci: game.moves[moment.ply].uci,
    arrow: arrowOf(game, moment),
    isGood: toneOf(moment) === "good",
    headline: describeHeadline(text, game, analysis),
    why: describeReason(text, game, moment, analysis.level),
    outcome: `${describeResult(text, game)} ${describeOpponent(text, game)}`,
    swing: swing && (isPlain(analysis) ? swing : `${text.t("chancesWere")} ${swing}`),
  };
}

function Example({ isMain, href, site, fen, isFlipped, move, uci, arrow, isGood, headline, why, outcome, swing }) {
  const { t } = useText();
  return (
    <Link className={`example ${isMain ? "example--main" : ""}`.trim()} href={href}>
      <Board
        fen={fen}
        isFlipped={isFlipped}
        label={move}
        site={site}
        marks={markMove(uci, isGood ? "good" : "bad")}
        arrows={isMain && arrow ? [arrow] : []}
      />
      {isMain ? (
        <span className="example__words">
          <b>{headline}</b>
          <span className="example__why">{why}</span>
          {swing && <span>{swing}</span>}
          <span className="example__more">{t("seeWholeGame")}</span>
        </span>
      ) : (
        <>
          <b>{headline}</b>
          <span>{outcome}</span>
          {swing && <span>{swing}</span>}
        </>
      )}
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
      <img src={pictureOf(code)} alt={t("extensionPicture")} width="1280" height="800" loading="lazy" />
    </section>
  );
}
