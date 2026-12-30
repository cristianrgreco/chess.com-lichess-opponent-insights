import { Link } from "@/components/Link.jsx";
import { Squares } from "@/components/Usernames.jsx";
import { useText } from "@/hooks/useText.js";
import { changeOf } from "@/library/ratings.js";
import { siteName } from "@/text/describe.js";
import { signed } from "@/text/signed.js";
import "./RatingTiles.css";

const WIDTH = 100;
const HEIGHT = 30;

export function RatingTiles({ ratings, chosen, onChoose, missing = [], isAlwaysChosen = false }) {
  const { t, tCount } = useText();
  const hasBothSites = new Set(ratings.map(({ site }) => site)).size > 1;
  return (
    <ul className="tiles" aria-label={t("gameTypes")} style={{ "--count": ratings.length }}>
      {ratings.map((rating) => {
        const { key, site, speed, games } = rating;
        const isChosen = key === chosen;
        const change = signed(changeOf(rating));
        return (
          <li key={key}>
            <button
              type="button"
              className="tile"
              aria-pressed={isChosen}
              onClick={() => onChoose(isChosen && !isAlwaysChosen ? null : rating)}
            >
              <span className="tile__name">
                {hasBothSites && <Squares site={site} />}
                {hasBothSites && <span className="visually-hidden">{siteName(site)}</span>}
                {t(`speed_${speed}`)}
              </span>
              <b>{games.at(-1).after}</b>
              <span className="tile__change">
                <span className="tile__short">{change}</span>
                <span className="tile__long">{tCount("ratingChange", games.length, { change })}</span>
              </span>
              <Line values={games.map(({ after }) => after)} />
              {isChosen && !isAlwaysChosen && (
                <svg className="tile__cross" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m6 6 12 12M18 6 6 18" />
                </svg>
              )}
            </button>
          </li>
        );
      })}
      {missing.map((site) => (
        <li key={site} className="tiles__missing">
          <Link className="username username--missing" href="/?change=1">
            {t("addPlayer", { site: siteName(site) })}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Line({ values }) {
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const path = values
    .map((value, i) => {
      const x = (i / (values.length - 1)) * WIDTH;
      const y = HEIGHT - ((value - low) / Math.max(1, high - low)) * HEIGHT;
      return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join("");
  return (
    <svg className="tile__line" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}
