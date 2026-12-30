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
  gotAway,
  wasSaved,
} from "@/library/ratings.js";
import { useRatingHistory } from "@/library/rating-history.js";
import { describeDecision, describeOpponent, describeResult, siteName } from "@/text/describe.js";
import { localeOf } from "@/text/index.js";
import { keyOf } from "@/storage/saved.js";
import "./RatingPage.css";

const MONTHS_MS = 91 * 24 * 60 * 60_000;
const MOST_DATES = 4;
const FEWEST_LOSSES = 30;
const STANDS_OUT = 10;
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
  const rating = ratings.find((item) => nameOf(item) === query.get("rating")) ?? ratings[0];
  const known = history[rating.site]?.[rating.speed];
  const names = ratings.map((item) => ({
    value: nameOf(item),
    name: t("ratingOf", { speed: t(`speed_${item.speed}`), site: siteName(item.site) }),
  }));

  return (
    <div className="rating">
      <div className="rating__heading">
        <h1>{t("rating")}</h1>
        {names.length > 1 ? (
          <Menu
            label={t("ratingWhich")}
            value={nameOf(rating)}
            options={names}
            onChoose={(value) => replaceQuery({ rating: value })}
          />
        ) : (
          <p>{names[0].name}</p>
        )}
      </div>
      <Graph rating={rating} known={known} storyOf={storyOf} />
      <Held games={rating.games} storyOf={storyOf} />
      {known && <LossEndings speed={rating.speed} points={known.points} />}
      <BothSites history={history} speed={rating.speed} />
    </div>
  );
}

const Menu = ({ label, value, options, onChoose }) => (
  <span className="choices">
    <span className="choices__select">
      <select
        className="choices__menu"
        aria-label={label}
        value={value}
        onChange={(event) => onChoose(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.name}
          </option>
        ))}
      </select>
    </span>
  </span>
);

function Graph({ rating, known, storyOf }) {
  const { t } = useText();
  const { query } = useLocation();
  const isMonths = query.get("range") === "months" && known;
  const View = isMonths ? Months : LastGames;
  return (
    <section className="rating__main">
      <View rating={rating} known={known} storyOf={storyOf} isShaded={query.has("swing")}>
        <Menu
          label={t("ratingRange")}
          value={isMonths ? "months" : "games"}
          options={[
            { value: "games", name: t("range_games", { count: rating.games.length }) },
            { value: "months", name: t("range_months") },
          ]}
          onChoose={(value) => replaceQuery({ range: value === "months" && value })}
        />
      </View>
    </section>
  );
}

function useDates() {
  const { code } = useText();
  return (at, month = "long", year = undefined) =>
    new Date(at).toLocaleDateString(localeOf(code), { day: "numeric", month, year });
}

function pickDates(times, most, write) {
  const names = times.map(write);
  const starts = names.flatMap((name, i) => (i === 0 || name !== names[i - 1] ? [i] : []));
  const spaced = starts.reduce((kept, i) => {
    const isApart = kept.length === 0 || i - kept.at(-1) >= times.length / (most + 0.5);
    return isApart && i < times.length * 0.9 ? [...kept, i] : kept;
  }, []);
  return spaced.map((i) => ({ x: i / (times.length - 1), name: names[i] }));
}

function LastGames({ rating: { site, games }, known, storyOf, isShaded, children }) {
  const text = useText();
  const { t, tCount } = text;
  const write = useDates();
  const count = games.length;
  const start = games[0].before;
  const now = games.at(-1).after;
  const change = now - start;
  const isAnyHeld = games.some(({ game }) => gotAway(storyOf(game)));
  const at = (i) => i / count;
  const yours = [{ x: 0, y: start }, ...games.map(({ after }, i) => ({ x: at(i + 1), y: after }))];
  const ifHeld = [{ x: 0, y: start }, ...ratingIfHeld(games, storyOf).map((y, i) => ({ x: at(i + 1), y }))];
  const band = yours.map(({ x }, i) => ({
    x,
    low: start - normalChange(site, i),
    high: start + normalChange(site, i),
  }));
  const dots = games.flatMap(({ game, after }, i) => (gotAway(storyOf(game)) ? [{ x: at(i + 1), y: after }] : []));
  const milestone = known && findMilestone(games, known.points);
  const isDip = change < 0 && -change <= normalChange(site, count);
  const describe = (i) => {
    if (i === 0) return `${start}`;
    const { game, after } = games[i - 1];
    const opponent = `${lowerFirst(describeResult(text, game))} ${describeOpponent(text, game)}`;
    return `${after}, ${opponent}, ${write(game.playedAt, "short")}`;
  };

  return (
    <>
      <Now rating={now} change={tCount("ratingChange", count, { change: signed(change) })} menu={children}>
        {isDip && <p>{tCount("ratingDip", count, { normal: roundedChange(site, count) })}</p>}
        <Records milestone={milestone?.game === games.at(-1).game ? milestone : null} best={known?.best} />
      </Now>
      <RatingChart
        lines={[{ name: "yours", points: yours }, ...(isAnyHeld ? [{ name: "held", points: ifHeld }] : [])]}
        band={isShaded ? band : null}
        dots={dots}
        dates={pickDates([games[0].game.playedAt, ...games.map(({ game }) => game.playedAt)], MOST_DATES, (time) =>
          write(time, "short"),
        )}
        label={t("ratingChart")}
        describe={describe}
      />
      {isAnyHeld && (
        <ul className="rating__legend">
          <Key name="dot" />
          <Key name="held" />
          {isShaded && <Key name="normal" />}
        </ul>
      )}
    </>
  );
}

function Records({ milestone, best }) {
  const { t } = useText();
  const write = useDates();
  if (!milestone && !best) return null;
  const since = milestone?.since;
  return (
    <p>
      {milestone && <b>{since ? t("milestone", { date: write(since) }) : t("milestoneBest")}. </b>}
      {best &&
        t("ratingBest", { rating: best.rating, date: write(best.at, "long", "numeric") }).replace(/ г\.\.$/, " г.")}
    </p>
  );
}

const Now = ({ rating, change, menu, children }) => (
  <div className="rating__now">
    <p className="rating__number">
      <b>{rating}</b> <span>{change}</span>
    </p>
    {menu}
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

function Months({ rating: { games }, known: { points, best }, children }) {
  const { t } = useText();
  const write = useDates();
  const shown = inRange(points);
  const [from, until] = [shown[0].at, shown.at(-1).at];
  const line = dailyLine(shown, from, until);
  const now = shown.at(-1).rating;
  const milestone = findMilestone(games, points);

  return (
    <>
      <Now rating={now} change={t("ratingChangeMonths", { change: signed(now - shown[0].rating) })} menu={children}>
        <Records milestone={milestone?.game === games.at(-1).game ? milestone : null} best={best} />
      </Now>
      <RatingChart
        lines={[{ name: "yours", points: line }]}
        dates={monthsBetween(from, until, write)}
        label={t("ratingChart")}
        describe={(i) => `${line[i].y}, ${write(line[i].at)}`}
      />
    </>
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
              <span className={`rating__key rating__key--${name}`} aria-hidden="true" /> <span>{siteName(name)}</span>{" "}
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

function Held({ games, storyOf }) {
  const text = useText();
  const { t, tCount } = text;
  const write = useDates();
  const held = findHeld(games, storyOf).toReversed();
  if (held.length === 0) return null;
  const points = sum(held.map((item) => item.points));
  const saved = games.filter(({ game }) => wasSaved(storyOf(game))).length;

  return (
    <section className="rating__section">
      <h2>
        <span>{t("held")}</span> <small>{tCount("heldFrom", games.length, { held: held.length, points })}</small>
      </h2>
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
      {saved > 0 && <p>{tCount("savedToo", saved)}</p>}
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
          const standsOut = shareOf(ending) - usual >= STANDS_OUT;
          return (
            <div key={ending} className={`endings__row ${standsOut ? "endings__row--more" : ""}`.trim()}>
              <dt>{t(`loss_${ending}`)}</dt>
              <dd className="endings__bar">
                <span className="endings__yours" style={{ width: `${shareOf(ending)}%` }} />
                <span className="endings__usual" style={{ left: `${usual}%` }} />
              </dd>
              <dd className="endings__share">
                <b>{shareOf(ending)}%</b>
              </dd>
              <dd className="endings__others">{t("lossEndings_others", { speed: t(`speed_${speed}`), usual })}</dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
