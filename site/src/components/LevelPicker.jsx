import { useText } from "@/hooks/useText.js";
import "./LevelPicker.css";

export function LevelPicker({ found: { parts, isClear, lowest }, chosen, onChoose }) {
  const { t } = useText();
  return (
    <div className="level-picker" role="group" aria-label={t("level")}>
      {parts.map(({ part, rating, difference }) => (
        <button key={part} type="button" aria-pressed={part === chosen} onClick={() => onChoose(part)}>
          <span className="level-picker__part">{t(`part_${part}`)}</span>
          <b>{rating}</b>
          <span className={isClear && part === lowest ? "bad" : ""}>{describeDifference(t, difference)}</span>
        </button>
      ))}
    </div>
  );
}

export function describeDifference(t, difference) {
  if (difference === 0) return t("partSame");
  return t(difference > 0 ? "partAbove" : "partBelow", { count: Math.abs(difference) });
}
