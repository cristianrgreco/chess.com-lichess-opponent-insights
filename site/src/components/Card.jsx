import { useEffect, useRef, useState } from "react";
import { Arrow } from "@/components/Arrow.jsx";
import { Downloading } from "@/components/Downloading.jsx";
import { MoveText } from "@/components/MoveText.jsx";
import { Sign } from "@/components/Sign.jsx";
import { isFromKeyboard, isSecondPress, notePointer } from "@/double-press.js";
import { useText } from "@/hooks/useText.js";
import "./Card.css";

export function Card({
  isAboutChances = false,
  takesFocus = false,
  heading,
  swing = "",
  isGood = false,
  verdict = null,
  isWaiting = false,
  sentences,
  buttons,
  link = null,
  actions,
  onPress,
  children,
}) {
  const { t } = useText();
  const [isKeyboardUsed, setIsKeyboardUsed] = useState(false);
  const title = useRef(null);
  useEffect(() => {
    if (takesFocus) title.current.focus({ preventScroll: true });
  }, [takesFocus]);

  const offered = [...buttons, link].map((button) => button?.action).join(" ");

  useEffect(() => {
    if (isKeyboardUsed && document.activeElement === document.body) title.current.focus({ preventScroll: true });
  }, [isKeyboardUsed, offered]);

  function press(event, action) {
    if (isSecondPress(event, action)) return;
    setIsKeyboardUsed(isFromKeyboard(event));
    onPress?.();
    actions[action](event);
  }

  return (
    <section className={`card ${isWaiting ? "card--waiting" : ""}`.trim()}>
      <div className="card__text" aria-live="polite">
        <div className="card__heading">
          <h2 ref={title} tabIndex={-1}>
            {verdict && <Sign isGood={verdict !== "bad"} label={verdict === "found" ? t("goodMove") : null} />}
            <MoveText>{heading}</MoveText>
          </h2>
          {swing && (
            <span className="card__swing">
              {isAboutChances && <small>{t("chancesWere")} </small>}
              <b className={isGood === null ? undefined : isGood ? "good" : "bad"}>{swing}</b>
            </span>
          )}
        </div>
        {sentences.length > 0 && (
          <p>
            <MoveText>{sentences.join(" ")}</MoveText>
          </p>
        )}
        {isWaiting && <Downloading />}
      </div>
      {(buttons.length > 0 || link) && (
        <div className="buttons" onPointerDown={notePointer}>
          {buttons.map(({ action, label, isMain, isOnward, isComing = false }) => (
            <button
              key={action}
              type="button"
              className={`button ${isMain ? "button--main" : ""}`}
              aria-disabled={isComing || undefined}
              onClick={(event) => !isComing && press(event, action)}
            >
              <span>
                <MoveText>{label}</MoveText>
              </span>
              {isOnward && <Arrow />}
            </button>
          ))}
          {link && (
            <button
              key={link.action}
              type="button"
              className="button button--back"
              onClick={(event) => press(event, link.action)}
            >
              <Arrow isBack />
              <span>
                <MoveText>{link.label}</MoveText>
              </span>
            </button>
          )}
        </div>
      )}
      {children}
    </section>
  );
}
