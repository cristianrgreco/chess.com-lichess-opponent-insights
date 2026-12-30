import { ChoiceMenu } from "@/components/Choices.jsx";
import { RatingChart } from "@/components/RatingChart.jsx";
import { useDates } from "@/hooks/useDates.js";
import { useText } from "@/hooks/useText.js";
import { compareLosses } from "@/library/losses.js";
import { dailyLine, inRange, monthsBetween, pickDates } from "@/library/rating-lines.js";
import {
  changeOf,
  findHeld,
  findMilestone,
  normalChange,
  ratingIfHeld,
  roundedChange,
  wasSaved,
} from "@/library/ratings.js";
import { describeOpponent, describeResult } from "@/text/describe.js";
import "./RatingPanel.css";

const MOST_DATES = 4;

const lowerFirst = (words) => words.charAt(0).toLocaleLowerCase() + words.slice(1);

export function RatingPanel({ rating, storyOf, range, onRange, isAway = false, onAway = null, hasLosses = false }) {
  const { t, tCount } = useText();
  const { games, known } = rating;
  const isMonths = range === "months" && known;
  const held = findHeld(games, storyOf);
  const saved = games.filter(({ game }) => game && wasSaved(storyOf(game))).length;
  const change = changeOf(rating);
  const isDip = change < 0 && -change <= normalChange(rating.site, games.length);
  const loss = hasLosses && compareLosses(rating)?.endings.find(({ standsOut }) => standsOut);
  const label = (
    <>
      <span className="rating-key rating-key--dot" aria-hidden="true" /> <span>{tCount("awayCount", held.length)}</span>
    </>
  );

  return (
    <section className="rating-panel">
      {isMonths ? <Months rating={rating} /> : <LastGames rating={rating} storyOf={storyOf} />}
      <div className="rating-panel__side">
        {known && (
          <ChoiceMenu
            label={t("ratingRange")}
            all={t("range_games", { count: games.length })}
            options={[{ value: "months", name: t("range_months") }]}
            value={range}
            onChoose={onRange}
          />
        )}
        <Records rating={rating} />
        {isDip && !isMonths && (
          <p>{tCount("ratingDip", games.length, { normal: roundedChange(rating.site, games.length) })}</p>
        )}
        {held.length > 0 && !isMonths && (
          <div className="rating-panel__away">
            {onAway ? (
              <button type="button" className="choices__option" aria-pressed={isAway} onClick={() => onAway(!isAway)}>
                {label}
              </button>
            ) : (
              <p className="rating-panel__key">{label}</p>
            )}
            <p className="rating-panel__key">
              <span className="rating-key rating-key--held" aria-hidden="true" />{" "}
              <span>{t("heldTo", { rating: Math.round(ratingIfHeld(games, storyOf).at(-1)) })}</span>
            </p>
            {saved > 0 && <p>{tCount("savedToo", saved)}</p>}
          </div>
        )}
        {loss && <p>{t(`lossMore_${loss.ending}`, loss)}</p>}
      </div>
    </section>
  );
}

function Records({ rating }) {
  const { t } = useText();
  const write = useDates();
  const milestone = findMilestone(rating);
  const best = rating.known?.best;
  if (!milestone?.isNow && !best) return null;
  return (
    <p>
      {milestone?.isNow && (
        <b>{milestone.since ? t("milestone", { date: write(milestone.since) }) : t("milestoneBest")}. </b>
      )}
      {best &&
        t("ratingBest", { rating: best.rating, date: write(best.at, "long", "numeric") }).replace(/ г\.\.$/, " г.")}
    </p>
  );
}

function LastGames({ rating: { games }, storyOf }) {
  const text = useText();
  const { t } = text;
  const write = useDates();
  const start = games[0].before;
  const at = (i) => i / games.length;
  const lineOf = (values) => [start, ...values].map((y, i) => ({ x: at(i), y }));
  const held = findHeld(games, storyOf);
  const first = games.indexOf(held[0]);
  const describe = (i) => {
    if (i === 0) return `${start}`;
    const { game, after, at: time } = games[i - 1];
    const words = game && `${lowerFirst(describeResult(text, game))} ${describeOpponent(text, game)}`;
    return [after, words, write(time, "short")].filter(Boolean).join(", ");
  };

  return (
    <RatingChart
      lines={[
        { name: "yours", points: lineOf(games.map(({ after }) => after)) },
        ...(held.length > 0 ? [{ name: "held", points: lineOf(ratingIfHeld(games, storyOf)).slice(first) }] : []),
      ]}
      dots={held.map((item) => ({ x: at(games.indexOf(item) + 1), y: item.after }))}
      dates={pickDates([games[0].at, ...games.map((item) => item.at)], MOST_DATES, (time) => write(time, "short"))}
      label={t("ratingChart")}
      describe={describe}
    />
  );
}

function Months({ rating: { known } }) {
  const { t } = useText();
  const write = useDates();
  const shown = inRange(known.points);
  const [from, until] = [shown[0].at, shown.at(-1).at];
  const line = dailyLine(shown, from, until);
  return (
    <RatingChart
      lines={[{ name: "yours", points: line }]}
      dates={monthsBetween(from, until, write)}
      label={t("ratingChart")}
      describe={(i) => `${line[i].y}, ${write(line[i].at)}`}
    />
  );
}
