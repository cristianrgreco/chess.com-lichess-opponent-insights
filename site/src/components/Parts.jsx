import { Arrow } from "@/components/Arrow.jsx";
import { Link } from "@/components/Link.jsx";
import { useText } from "@/hooks/useText.js";
import "./Parts.css";

const FARTHEST = 450;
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

export function Parts({ found: { parts, weakest }, chosen, onChoose }) {
  const { t } = useText();
  return (
    <ul className="parts">
      {parts.map(({ part, rating, difference }) => (
        <li key={part}>
          <button type="button" className="part" aria-pressed={part === chosen} onClick={() => onChoose(part)}>
            <span className="part__name">{t(`part_${part}`)}</span>
            <b className="part__rating">{rating}</b>
            <span className={`part__difference ${part === weakest ? "bad" : ""}`}>
              {difference === 0
                ? t("partSame")
                : t(difference > 0 ? "partAbove" : "partBelow", { count: Math.abs(difference) })}
            </span>
            <span className="part__bar" aria-hidden="true">
              <span
                className={part === weakest ? "part__fill part__fill--weakest" : "part__fill"}
                style={{
                  left: difference < 0 ? placeOf(difference) : "50%",
                  right: difference > 0 ? `calc(100% - ${placeOf(difference)})` : "50%",
                }}
              />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
