import { useState } from "react";
import { Arrow } from "@/components/Arrow.jsx";
import { Board } from "@/components/Board.jsx";
import { Link } from "@/components/Link.jsx";
import { PlayerForm } from "@/components/PlayerForm.jsx";
import { REVIEWS_URL, SOURCE_URL, STORE_URL } from "@/config.js";
import { arrowOf, isPlain, toneOf, turnOf } from "@/game/moments.js";
import { markMove } from "@/game/puzzle.js";
import { findWorthALook } from "@/library/worth-a-look.js";
import { hasPlayers, keyOf, readHasExtension } from "@/storage/saved.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { addressOf, useLocation } from "@/hooks/useLocation.js";
import { usePageTitle } from "@/hooks/usePageTitle.js";
import { useText } from "@/hooks/useText.js";
import EXAMPLES from "@/pages/examples.json";
import { countUse } from "@/usage/usage.js";
import {
  describeHeadline,
  describeOpponent,
  describeReason,
  describeResult,
  describeSwing,
  moveName,
} from "@/text/describe.js";
import "./HomePage.css";

const PICTURES = import.meta.glob("@extension/readme/chesscom-*.png", {
  eager: true,
  query: "?url",
  import: "default",
});
const PROMISES = ["fair", "private", "open"];

const pictureOf = (code) => Object.entries(PICTURES).find(([path]) => path.endsWith(`-${code}.png`))?.[1];

export function HomePage() {
  const { t } = useText();
  usePageTitle();
  const [isKnown] = useState(hasPlayers);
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
      <Extension isInstalled={hasExtension} />
      <Steps />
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
                swing={t("swing", { before, after })}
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
    arrow: arrowOf(moment),
    isGood: toneOf(moment) === "good",
    headline: describeHeadline(text, game, analysis),
    why: describeReason(text, game, moment, analysis.level),
    outcome: `${describeResult(text, game)} ${describeOpponent(text, game)}`,
    swing,
    isPlain: isPlain(analysis),
  };
}

function Example({ isMain, href, site, fen, isFlipped, move, uci, arrow, isGood, headline, why, outcome, ...chances }) {
  const { t } = useText();
  const { swing, isPlain: isInWords = false } = chances;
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
      <span className="example__words">
        <b>{headline}</b>
        {isMain ? (
          <>
            <span className="example__why">{why}</span>
            {swing && (
              <span>
                {!isInWords && `${t("chancesWere")} `}
                <Swing isGood={isGood}>{swing}</Swing>
              </span>
            )}
            <span className="button example__more">
              {t("seeWholeGame")}
              <Arrow />
            </span>
          </>
        ) : (
          <>
            <span>{outcome}</span>
            <span className="example__go">
              {swing && <Swing isGood={isGood}>{swing}</Swing>}
              <Arrow />
            </span>
          </>
        )}
      </span>
    </Link>
  );
}

const Swing = ({ isGood, children }) => <span className={isGood ? "good" : "bad"}>{children}</span>;

const RESULTS = [
  ["won", 36],
  ["drawn", 4],
  ["lost", 24],
];

function OpponentPicture() {
  const { t } = useText();
  const squares = RESULTS.flatMap(([result, count]) => Array(count).fill(result));
  return (
    <>
      <span className="step-board">
        {squares.map((result, i) => (
          <i key={i} className={`step-board__${result} ${(Math.floor(i / 8) + i) % 2 ? "step-board__dark" : ""}`} />
        ))}
      </span>
      <span className="step__words">
        <b className="step__figure">56%</b>
        {t("step_duringStat")}
      </span>
    </>
  );
}

function CardPicture() {
  const { t, code } = useText();
  const [{ fen, arrow, uci, headline, before, after }] = EXAMPLES;
  return (
    <>
      <Board fen={fen} label="" marks={markMove(uci, "bad")} arrows={[arrow]} />
      <span className="step__words">
        <b>{headline[code]}</b>
        <span className="bad">{t("swing", { before, after })}</span>
      </span>
    </>
  );
}

const HABITS = [
  ["threat", 5],
  ["danger", 3],
];

function HabitsPicture() {
  const { t, tCount } = useText();
  return (
    <span className="step__habits">
      {HABITS.map(([pattern, count]) => (
        <span key={pattern} className="pattern">
          <b>{t(`pattern_${pattern}`)}</b>
          <span className="pattern__count">{tCount("patternGames", count)}</span>
          <span className="pattern__bar">
            <span style={{ width: `${count * 10}%` }} />
          </span>
        </span>
      ))}
    </span>
  );
}

const STEPS = [
  ["during", OpponentPicture],
  ["after", CardPicture],
  ["review", HabitsPicture],
];

function Steps() {
  const { t } = useText();
  return (
    <section className="home__section">
      <h2>{t("homeTogether")}</h2>
      <ol className="home__columns home__steps">
        {STEPS.map(([step, Picture]) => (
          <li key={step}>
            <span className="step__picture" aria-hidden="true">
              <Picture />
            </span>
            <h3>{t(`step_${step}Title`)}</h3>
            <p>{t(`step_${step}Text`)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Extension({ isInstalled }) {
  const { t, code } = useText();
  return (
    <section className="home__section home__extension">
      <div className="home__intro">
        <h2>{t("extensionTitle")}</h2>
        <p className="home__lead">{t("extensionText")}</p>
        <a
          className={`button ${isInstalled ? "" : "button--main"}`.trim()}
          href={isInstalled ? REVIEWS_URL : STORE_URL}
          onClick={() => countUse("openStore")}
        >
          {t(isInstalled ? "rateExtension" : "getExtension")}
        </a>
        <p className="small">{t(isInstalled ? "extensionInstalled" : "extensionNote")}</p>
      </div>
      <img src={pictureOf(code)} alt={t("extensionPicture")} width="1280" height="800" loading="lazy" />
    </section>
  );
}
