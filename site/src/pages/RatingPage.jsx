import { ChancesLine } from "@/components/Chart.jsx";
import { GameRow } from "@/components/GameRow.jsx";
import { RatingChart } from "@/components/RatingChart.jsx";
import { useLibrary } from "@/hooks/useLibrary.js";
import { replaceQuery, useLocation } from "@/hooks/useLocation.js";
import { usePageTitle } from "@/hooks/usePageTitle.js";
import { useText } from "@/hooks/useText.js";
import {
  findHeld,
  findMilestone,
  normalChange,
  ratingIfHeld,
  ratingsIn,
  roundedChange,
  wasWinning,
} from "@/library/ratings.js";
import { useRatingHistory } from "@/library/rating-history.js";
import { describeDecision, describeOpponent, describeResult, siteName } from "@/text/describe.js";
import { localeOf } from "@/text/index.js";
import { keyOf } from "@/storage/saved.js";
import "./RatingPage.css";

const MONTHS_MS = 91 * 24 * 60 * 60_000;
const MOST_DATES = 4;
const FEWEST_LOSSES = 30;
const LOSS_ENDINGS = ["time", "checkmate", "resignation"];
const USUAL_LOSSES = {
  bullet: { time: 47, checkmate: 34, resignation: 14 },
  blitz: { time: 22, checkmate: 38, resignation: 35 },
  rapid: { time: 5, checkmate: 41, resignation: 48 },
};
const LICHESS_BLITZ = [
  [500, 1090],
  [1000, 1425],
  [1500, 1755],
  [2000, 2080],
  [2500, 2410],
];

const signed = (points) => `${points > 0 ? "+" : ""}${points}`.replace("-", "−");
const lowerFirst = (words) => words.charAt(0).toLocaleLowerCase() + words.slice(1);
const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);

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
  const ratings = ratingsIn(games);
  if (ratings.length === 0) return <h1>{t("rating")}</h1>;

  const nameOf = ({ site, speed }) => `${site}-${speed}`;
  const chosen = query.get("rating") ?? nameOf(ratings[0]);
  const isBoth = chosen.startsWith("both-");
  const speed = chosen.split("-")[1];
  const rating = ratings.find((item) => nameOf(item) === chosen) ?? ratings[0];
  const isMonths = isBoth || query.get("range") === "months";
  const shared = ratings.filter((item) => ratings.some((other) => other.speed === item.speed && other !== item));
  const speeds = [...new Set(shared.map((item) => item.speed))];
  const points = history[rating.site]?.[rating.speed];

  return (
    <div className="rating">
      <div className="rating__heading">
        <h1>{t("rating")}</h1>
        <div className="rating__choices">
          <Menu label={t("ratingWhich")} value={chosen} onChoose={(value) => replaceQuery({ rating: value })}>
            {ratings.map((item) => (
              <option key={item.key} value={nameOf(item)}>
                {t("ratingOf", { speed: t(`speed_${item.speed}`), site: siteName(item.site) })}
              </option>
            ))}
            {speeds.map((both) => (
              <option key={both} value={`both-${both}`}>
                {t("bothSites", { speed: t(`speed_${both}`) })}
              </option>
            ))}
          </Menu>
          <Menu
            label={t("ratingRange")}
            value={isMonths ? "months" : "games"}
            onChoose={(value) => replaceQuery({ range: value === "months" && value })}
          >
            {!isBoth && <option value="games">{t("range_games", { count: rating.games.length })}</option>}
            <option value="months">{t("range_months")}</option>
          </Menu>
        </div>
      </div>
      {isBoth && <BothSites history={history} speed={speed} />}
      {!isBoth && isMonths && points && <Months rating={rating} history={points} />}
      {!isBoth && !isMonths && <LastGames rating={rating} storyOf={storyOf} history={points} />}
      {!isBoth && <Held games={rating.games} storyOf={storyOf} />}
      {!isBoth && points && <LossEndings speed={rating.speed} points={points.points} />}
    </div>
  );
}

const Menu = ({ label, value, onChoose, children }) => (
  <span className="choices">
    <span className="choices__select">
      <select
        className="choices__menu"
        aria-label={label}
        value={value}
        onChange={(event) => onChoose(event.target.value)}
      >
        {children}
      </select>
    </span>
  </span>
);

function useDates() {
  const { code } = useText();
  return (at, month = "long", year = undefined) =>
    new Date(at).toLocaleDateString(localeOf(code), { day: "numeric", month, year });
}

function pickDates(times, most, write) {
  const count = Math.min(most, times.length);
  const named = Array.from({ length: count }, (_, i) => {
    const index = Math.round((i / count) * (times.length - 1));
    return { x: index / (times.length - 1), name: write(times[index]) };
  });
  return named.filter(({ name }, i) => i === 0 || name !== named[i - 1].name);
}

function LastGames({ rating: { site, games }, storyOf, history }) {
  const text = useText();
  const { t, tCount } = text;
  const write = useDates();
  const count = games.length;
  const start = games[0].before;
  const now = games.at(-1).after;
  const change = now - start;
  const held = ratingIfHeld(games, storyOf);
  const isAnyHeld = games.some(({ game }) => wasWinning(game, storyOf(game)));
  const at = (i) => i / count;
  const yours = [{ x: 0, y: start }, ...games.map(({ after }, i) => ({ x: at(i + 1), y: after }))];
  const ifHeld = [{ x: 0, y: start }, ...held.map((y, i) => ({ x: at(i + 1), y }))];
  const band = yours.map(({ x }, i) => ({
    x,
    low: start - normalChange(site, i),
    high: start + normalChange(site, i),
  }));
  const dots = games.flatMap(({ game, after }, i) =>
    wasWinning(game, storyOf(game)) ? [{ x: at(i + 1), y: after }] : [],
  );
  const normal = roundedChange(site, count);
  const milestone = history && findMilestone(games, history.points);
  const describe = (i) => {
    if (i === 0) return `${start}`;
    const { game, after } = games[i - 1];
    return `${after}, ${lowerFirst(describeResult(text, game))} ${describeOpponent(text, game)}, ${write(game.playedAt, "short")}`;
  };

  return (
    <section className="rating__main">
      <Now rating={now} change={tCount("ratingChange", count, { change: signed(change) })}>
        <p>{t(Math.abs(change) <= normalChange(site, count) ? "ratingNormal" : "ratingUnusual", { count, normal })}</p>
        <p>
          {milestone && <b>{describeMilestone(text, milestone, write)}. </b>}
          {history?.best && <Best best={history.best} />}
        </p>
      </Now>
      <RatingChart
        lines={[{ name: "yours", points: yours }, ...(isAnyHeld ? [{ name: "held", points: ifHeld }] : [])]}
        band={band}
        dots={dots}
        dates={pickDates([games[0].game.playedAt, ...games.map(({ game }) => game.playedAt)], MOST_DATES, (time) =>
          write(time, "short"),
        )}
        label={t("ratingChart")}
        describe={describe}
      />
      <ul className="rating__legend">
        <Key name="yours" />
        {isAnyHeld && <Key name="held" />}
        {isAnyHeld && <Key name="dot" />}
        <Key name="normal" />
      </ul>
    </section>
  );
}

export const describeMilestone = ({ t }, { since }, write) =>
  since ? t("milestone", { date: write(since) }) : t("milestoneBest");

function Best({ best }) {
  const { t } = useText();
  const write = useDates();
  return t("ratingBest", { rating: best.rating, date: write(best.at, "long", "numeric") });
}

const Now = ({ rating, change, children }) => (
  <div className="rating__now">
    <p className="rating__number">
      <b>{rating}</b> <span>{change}</span>
    </p>
    <div className="rating__facts">{children}</div>
  </div>
);

function Key({ name }) {
  const { t } = useText();
  return (
    <li>
      <span className={`rating__key rating__key--${name}`} aria-hidden="true" />
      <span>{t(`line_${name}`)}</span>
    </li>
  );
}

const inRange = (points) => {
  const from = Math.max(points.at(-1).at - MONTHS_MS, points[0].at);
  return points.filter(({ at }) => at >= from);
};

function dailyLine(points, from, until, value = (rating) => rating) {
  const daily = points.filter(
    ({ at }, i) => i === points.length - 1 || new Date(at).toDateString() !== new Date(points[i + 1].at).toDateString(),
  );
  const line = daily.map(({ at, rating }) => ({ x: (at - from) / (until - from), y: value(rating), at }));
  return [{ ...line[0], x: 0 }, ...line, { ...line.at(-1), x: 1 }];
}

function monthsBetween(from, until, write) {
  const starts = [];
  const date = new Date(from);
  for (let month = date.getMonth() + 1; ; month++) {
    const start = new Date(date.getFullYear(), month, 1).getTime();
    if (start >= until) return starts;
    starts.push({ x: (start - from) / (until - from), name: write(start, "short") });
  }
}

function Months({ rating: { games }, history: { points, best } }) {
  const text = useText();
  const { t } = text;
  const write = useDates();
  const shown = inRange(points);
  const [from, until] = [shown[0].at, shown.at(-1).at];
  const line = dailyLine(shown, from, until);
  const now = shown.at(-1).rating;
  const milestone = findMilestone(games, points);

  return (
    <section className="rating__main">
      <Now rating={now} change={t("ratingChangeMonths", { change: signed(now - shown[0].rating) })}>
        <p>
          {milestone && <b>{describeMilestone(text, milestone, write)}. </b>}
          {best && <Best best={best} />}
        </p>
      </Now>
      <RatingChart
        lines={[{ name: "yours", points: line }]}
        dates={monthsBetween(from, until, write)}
        label={t("ratingChart")}
        describe={(i) => `${line[i].y}, ${write(line[i].at)}`}
      />
    </section>
  );
}

function BothSites({ history, speed }) {
  const { t } = useText();
  const write = useDates();
  const sites = ["chesscom", "lichess"].filter((site) => history[site]?.[speed]);
  if (sites.length < 2) return null;
  const found = sites.map((site) => ({ site, points: history[site][speed].points }));
  const until = Math.max(...found.map(({ points }) => points.at(-1).at));
  const from = until - MONTHS_MS;
  const lines = found.map(({ site, points }) => {
    const shown = points.filter(({ at }) => at >= from);
    const start = (points.findLast(({ at }) => at < from) ?? shown[0]).rating;
    return {
      name: site,
      now: shown.at(-1).rating,
      change: shown.at(-1).rating - start,
      points: dailyLine(shown, from, until, (rating) => rating - start),
    };
  });

  return (
    <section className="rating__main">
      <div className="rating__sites">
        {lines.map(({ name, now, change }) => (
          <div key={name}>
            <p className="rating__site">
              <span className={`rating__key rating__key--${name}`} aria-hidden="true" /> <span>{siteName(name)}</span>
            </p>
            <p className="rating__number">
              <b>{now}</b> <span>{t("ratingChangeMonths", { change: signed(change) })}</span>
            </p>
          </div>
        ))}
      </div>
      <RatingChart lines={lines} dates={monthsBetween(from, until, write)} label={t("ratingChart")} isChange />
      <p>{t("ratingMatch", { rating: lines[0].now, other: matchOnLichess(lines[0].now) })}</p>
    </section>
  );
}

function Held({ games, storyOf }) {
  const text = useText();
  const { t, tCount } = text;
  const write = useDates();
  const held = findHeld(games, storyOf).toReversed();
  if (held.length === 0) return null;
  const total = sum(held.map(({ points }) => points));

  return (
    <section className="rating__section">
      <h2>
        <span>{t("held")}</span> <small>{tCount("heldFrom", games.length, { held: held.length, points: total })}</small>
      </h2>
      <ul>
        {held.map(({ game, points }) => (
          <li key={keyOf(game)}>
            <GameRow game={game} story={storyOf(game)}>
              <span className="game-row__why">{describeDecision(text, game, storyOf(game)).sentences[0]}</span>
              <span className="game-row__chances" aria-hidden="true">
                <ChancesLine chances={storyOf(game).chances} plies={game.moves.length} />
              </span>
              <span className="game-row__details">
                <b>{tCount("patternPoints", points)}</b>
                <small>{write(game.playedAt, "short")}</small>
              </span>
            </GameRow>
          </li>
        ))}
      </ul>
    </section>
  );
}

function LossEndings({ speed, points }) {
  const { t, tCount } = useText();
  const lost = points.filter(({ lostBy }) => lostBy);
  if (lost.length < FEWEST_LOSSES || !USUAL_LOSSES[speed]) return null;
  const shareOf = (ending) => Math.round((100 * lost.filter(({ lostBy }) => lostBy === ending).length) / lost.length);
  const total = sum(Object.values(USUAL_LOSSES[speed]));

  return (
    <section className="rating__section">
      <h2>
        <span>{t("lossEndings")}</span> <small>{tCount("lossEndingsFrom", lost.length)}</small>
      </h2>
      <dl className="endings">
        {LOSS_ENDINGS.map((ending) => {
          const usual = Math.round((100 * USUAL_LOSSES[speed][ending]) / total);
          return (
            <div key={ending} className="endings__row">
              <dt>{t(`loss_${ending}`)}</dt>
              <dd className="endings__bar">
                <span className="endings__yours" style={{ width: `${shareOf(ending)}%` }} />
                <span className="endings__usual" style={{ left: `${usual}%` }} />
              </dd>
              <dd className="endings__share">
                <b>{shareOf(ending)}%</b>
              </dd>
              <dd className="endings__others">
                {t("lossEndings_others")} {usual}%
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
