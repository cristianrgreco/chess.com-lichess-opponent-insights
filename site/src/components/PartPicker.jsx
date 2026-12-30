import { useEffect, useRef } from "react";
import { useText } from "@/hooks/useText.js";
import "./PartPicker.css";

export function PartPicker({ found: { parts, isClear, lowest }, chosen, takesFocus, onChoose }) {
  const { t } = useText();
  const group = useRef(null);
  useEffect(() => {
    if (takesFocus) group.current.querySelector("[aria-pressed=true]").focus({ preventScroll: true });
  }, [takesFocus]);
  return (
    <div ref={group} className="part-picker" role="group" aria-labelledby="part-picker">
      <span id="part-picker" className="part-picker__title">
        {t("partRatings")}
      </span>
      {parts.map(({ part, rating, difference }) => (
        <button key={part} type="button" aria-pressed={part === chosen} onClick={() => onChoose(part)}>
          <span className="part-picker__part">{t(`part_${part}`)}</span>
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
