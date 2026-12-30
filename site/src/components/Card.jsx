import { useEffect, useRef, useState } from "react";
import { Arrow } from "@/components/Arrow.jsx";
import { Mark } from "@/components/Board.jsx";
import { MoveText } from "@/components/MoveText.jsx";
import { isFromKeyboard, isSecondPress, notePointer } from "@/double-press.js";
import { useText } from "@/hooks/useText.js";
import "./Card.css";

export function Card({
  isAboutChances = false,
  takesFocus = false,
  heading,
  swing = "",
  note = "",
  isGood = false,
  verdict = null,
  sentences,
  aim = "",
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
    if (isSecondPress(event)) return;
    setIsKeyboardUsed(isFromKeyboard(event));
    onPress();
    actions[action]();
  }

  return (
    <section className="card">
      <div className="card__text" aria-live="polite">
        <div className="card__heading">
          <h2 ref={title} tabIndex={-1}>
            {verdict && <Mark isGood={verdict === "good"} />}
            <MoveText>{heading}</MoveText>
          </h2>
          {note && <small className="card__note">{note}</small>}
          {swing && (
            <span className="card__swing">
              {isAboutChances && <small>{t("chancesWere")} </small>}
              <b className={isGood ? "good" : "bad"}>{swing}</b>
            </span>
          )}
        </div>
        {sentences.length > 0 && (
          <p>
            <MoveText>{sentences.join(" ")}</MoveText>
          </p>
        )}
        {aim && <p className="card__aim">{aim}</p>}
      </div>
      {(buttons.length > 0 || link) && (
        <div className="buttons" onPointerDown={notePointer}>
          {buttons.map(({ action, label, isMain, isOnward, isWaiting }) => (
            <button
              key={action}
              type="button"
              className={`button ${isMain ? "button--main" : ""}`}
              aria-disabled={isWaiting || undefined}
              onClick={(event) => !isWaiting && press(event, action)}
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
