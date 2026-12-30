import { Arrow } from "@/components/Arrow.jsx";
import { Link } from "@/components/Link.jsx";
import { RatingLine } from "@/components/RatingChart.jsx";
import { useText } from "@/hooks/useText.js";
import { ratingIfHeld, ratingsIn } from "@/library/ratings.js";
import { siteName } from "@/text/describe.js";
import "./RatingRow.css";

const FEWEST = 10;

export function RatingRow({ games, storyOf }) {
  const { t, tCount } = useText();
  const [rating] = ratingsIn(games);
  if (!rating || rating.games.length < FEWEST) return null;
  const { site, speed, games: rated } = rating;
  const now = rated.at(-1).after;
  const lost = Math.round(ratingIfHeld(rated, storyOf).at(-1) - now);

  return (
    <Link className="rating-row" href={`/rating?rating=${site}-${speed}`}>
      <span className="rating-row__name">
        <b>{now}</b> <span>{t("ratingOf", { speed: t(`speed_${speed}`), site: siteName(site) })}</span>
      </span>
      <RatingLine points={rated.map(({ after }) => after)} />
      <span className="rating-row__lost">{lost > 0 && tCount("heldPoints", lost)}</span>
      <Arrow />
    </Link>
  );
}
