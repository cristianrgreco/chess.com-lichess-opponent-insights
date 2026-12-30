import { Arrow } from "@/components/Arrow.jsx";
import { Link } from "@/components/Link.jsx";
import { useText } from "@/hooks/useText.js";
import "./Parts.css";

const FARTHEST = 650;
const placeOf = (difference) => `${50 + (difference / FARTHEST) * 50}%`;

export function PartsRow({ found: { parts, weakest } }) {
  const { t } = useText();
  return (
    <Link className="parts-row" href={weakest ? `/parts?part=${weakest}` : "/parts"}>
      <b className="parts-row__title">{t("parts")}</b>
      <span className="parts-row__short">{weakest ? t(`weakest_${weakest}`) : t("parts")}</span>
      <span className="parts-row__parts">
        {parts.map(({ part, rating }) => (
          <span key={part} className={part === weakest ? "parts-row__weakest" : ""}>
            {t(`part_${part}`)} <b>{rating}</b>
          </span>
        ))}
      </span>
      <Arrow />
    </Link>
  );
}

export function Parts({ found: { parts, weakest }, rating, chosen, onChoose }) {
  const { t } = useText();
  return (
    <div className="scale">
      <p className="scale__you" aria-hidden="true">
        <span>
          {t("yourRating")} <b>{rating}</b>
        </span>
      </p>
      <ul>
        {parts.map(({ part, rating: level, difference, range }) => (
          <li key={part}>
            <button
              type="button"
              className={`scale__part ${part === weakest ? "scale__part--weakest" : ""}`}
              aria-pressed={part === chosen}
              onClick={() => onChoose(part)}
            >
              <span className="scale__name">{t(`part_${part}`)}</span>
              <span className="scale__track" aria-hidden="true">
                <span
                  className="scale__range"
                  style={{ left: placeOf(difference - range), right: `calc(100% - ${placeOf(difference + range)})` }}
                />
                <span className="scale__dot" style={{ left: placeOf(difference) }} />
              </span>
              <b className="scale__rating">{level}</b>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
