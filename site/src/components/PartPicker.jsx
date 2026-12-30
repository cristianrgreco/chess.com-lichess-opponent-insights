import { useEffect, useRef } from "react";
import { useText } from "@/hooks/useText.js";
import "./PartPicker.css";

export function PartPicker({ title, parts, weakest = null, chosen, isWaiting = false, takesFocus, onChoose }) {
  const { t } = useText();
  const group = useRef(null);
  useEffect(() => {
    if (takesFocus) group.current.querySelector("[aria-pressed=true]").focus({ preventScroll: true });
  }, [takesFocus]);
  return (
    <div ref={group} className="part-picker" role="group" aria-labelledby="part-picker">
      <span id="part-picker" className="part-picker__title">
        {title}
      </span>
      {parts.map(({ part, rating, difference }) => (
        <button key={part} type="button" aria-pressed={part === chosen} onClick={() => onChoose(part)}>
          <span className="part-picker__part">{t(`part_${part}`)}</span>
          {isWaiting && <Blanks />}
          {rating && (
            <>
              <b>{rating}</b>
              <span className={part === weakest ? "bad" : ""}>{describeDifference(t, difference)}</span>
            </>
          )}
        </button>
      ))}
    </div>
  );
}

function Blanks() {
  const { t } = useText();
  return (
    <span className="part-picker__blanks" aria-hidden="true">
      <b className="blank-text">1500</b>
      <span className="blank-text">{t("partSame")}</span>
    </span>
  );
}

export function describeDifference(t, difference) {
  if (difference === 0) return t("partSame");
  return t(difference > 0 ? "partAbove" : "partBelow", { count: Math.abs(difference) });
}
