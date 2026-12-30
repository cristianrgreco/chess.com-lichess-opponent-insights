import { ChancesLine } from "@/components/Chart.jsx";
import { GameRow } from "@/components/GameRow.jsx";
import { Patterns } from "@/components/Patterns.jsx";
import { RatingChart } from "@/components/RatingChart.jsx";
import { RatingPanel } from "@/components/RatingPanel.jsx";
import { RatingTiles } from "@/components/RatingTiles.jsx";
import { useDates } from "@/hooks/useDates.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { navigate, replaceQuery, useLocation } from "@/hooks/useLocation.js";
import { usePageTitle } from "@/hooks/usePageTitle.js";
import { useText } from "@/hooks/useText.js";
import { compareLosses } from "@/library/losses.js";
import { countPatterns } from "@/library/patterns.js";
import { useRatingHistory } from "@/library/rating-history.js";
import { dailyLine, monthsBetween, MONTHS_MS } from "@/library/rating-lines.js";
import { findHeld, pointsByPattern, ratingsIn } from "@/library/ratings.js";
import { keyOf } from "@/storage/saved.js";
import { describeDecision, siteName } from "@/text/describe.js";
import { signed } from "@/text/signed.js";
import "./RatingPage.css";

const LICHESS_BLITZ = [
  [500, 1090],
  [1000, 1425],
  [1500, 1755],
  [2000, 2080],
  [2500, 2410],
];

function matchOnLichess(rating) {
  const next = LICHESS_BLITZ.findIndex(([chesscom]) => chesscom > rating);
  const [[low, lowMatch], [high, highMatch]] = [LICHESS_BLITZ[next - 1], LICHESS_BLITZ[next]];
  return Math.round((lowMatch + ((rating - low) / (high - low)) * (highMatch - lowMatch)) / 10) * 10;
}

export function RatingPage() {
  const { t } = useText();
  usePageTitle(t("rating"));
  const { games, storyOf, players } = useLibrary();
  const { query } = useLocation();
  const history = useRatingHistory(players);
  const ratings = ratingsIn(games, history);
  if (ratings.length === 0) return <h1>{t("rating")}</h1>;

  const rating = ratings.find(({ key }) => key === query.get("rating")) ?? ratings[0];
  const lost = rating.read
    .filter(({ result }) => result === "lost")
    .map(storyOf)
    .filter(Boolean);
  const patterns = countPatterns(lost);
  const { site, speed } = rating;

  return (
    <div className="rating">
      <h1>{t("rating")}</h1>
      <RatingTiles
        ratings={ratings}
        chosen={rating.key}
        isAlwaysChosen
        onChoose={({ key }) => replaceQuery({ rating: key })}
      />
      <RatingPanel
        rating={rating}
        storyOf={storyOf}
        range={query.get("range")}
        onRange={(range) => replaceQuery({ range })}
      />
      {patterns.length > 0 && (
        <Patterns
          patterns={patterns}
          points={pointsByPattern([rating], storyOf)}
          lost={lost.length}
          chosen={null}
          canPractise
          due={0}
          onChoose={(pattern) => navigate(`/games?${new URLSearchParams({ site, speed, result: "lost", pattern })}`)}
        />
      )}
      <Held games={rating.games} storyOf={storyOf} />
      <LossEndings rating={rating} />
      <BothSites history={history} speed={speed} />
    </div>
  );
}

function Held({ games, storyOf }) {
  const text = useText();
  const { t } = text;
  const write = useDates();
  const held = findHeld(games, storyOf).toReversed();
  if (held.length === 0) return null;
  return (
    <section className="rating__section">
      <h2>{t("held")}</h2>
      <ul>
        {held.map(({ game }) => (
          <li key={keyOf(game)}>
            <GameRow game={game} story={storyOf(game)}>
              <span className="game-row__why">{describeDecision(text, game, storyOf(game)).sentences[0]}</span>
              <span className="game-row__chances" aria-hidden="true">
                <ChancesLine chances={storyOf(game).chances} plies={game.moves.length} />
              </span>
              <span className="game-row__details">
                <span>{write(game.playedAt, "short")}</span>
              </span>
            </GameRow>
          </li>
        ))}
      </ul>
    </section>
  );
}

function LossEndings({ rating }) {
  const { t, tCount } = useText();
  const losses = compareLosses(rating);
  if (!losses) return null;
  return (
    <section className="rating__section">
      <h2>
        <span>{t("lossEndings")}</span> <small>{tCount("lossEndingsFrom", losses.count)}</small>
      </h2>
      <dl className="endings">
        {losses.endings.map(({ ending, yours, usual, standsOut }) => (
          <div key={ending} className={`endings__row ${standsOut ? "endings__row--more" : ""}`.trim()}>
            <dt>{t(`loss_${ending}`)}</dt>
            <dd className="endings__bar">
              <span className="endings__yours" style={{ width: `${yours}%` }} />
              <span className="endings__usual" style={{ left: `${usual}%` }} />
            </dd>
            <dd className="endings__share">
              <b>{yours}%</b>
            </dd>
            <dd className="endings__others">{t("lossEndings_others", { speed: t(`speed_${rating.speed}`), usual })}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function BothSites({ history, speed }) {
  const { t } = useText();
  const write = useDates();
  const found = ["chesscom", "lichess"].flatMap((site) => {
    const points = history[site]?.[speed]?.points;
    return points ? [{ site, points }] : [];
  });
  if (found.length < 2) return null;
  const until = Math.max(...found.map(({ points }) => points.at(-1).at));
  const from = until - MONTHS_MS;
  const lines = found.map(({ site, points }) => {
    const shown = points.filter(({ at }) => at >= from);
    const start = (points.findLast(({ at }) => at < from) ?? shown[0]).rating;
    return {
      name: site,
      now: shown.at(-1).rating,
      points: dailyLine(shown, from, until, (rating) => rating - start),
    };
  });

  return (
    <section className="rating__section">
      <h2>
        <span>{t("bothSites", { speed: t(`speed_${speed}`) })}</span>{" "}
        <small>{t("ratingSince", { date: write(from) })}</small>
      </h2>
      <div className="rating__main">
        <ul className="rating__sites">
          {lines.map(({ name, now }) => (
            <li key={name}>
              <span className={`rating-key rating-key--${name}`} aria-hidden="true" /> <span>{siteName(name)}</span>{" "}
              <b>{now}</b>
            </li>
          ))}
        </ul>
        <RatingChart
          lines={lines}
          dates={monthsBetween(from, until, write)}
          label={t("bothSites", { speed: t(`speed_${speed}`) })}
          describe={(i) => `${signed(lines[0].points[i].y)}, ${write(lines[0].points[i].at)}`}
          isChange
        />
        {speed === "blitz" && <p>{t("ratingMatch", { rating: lines[0].now, other: matchOnLichess(lines[0].now) })}</p>}
      </div>
    </section>
  );
}
