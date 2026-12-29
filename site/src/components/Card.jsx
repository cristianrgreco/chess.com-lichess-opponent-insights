import { useEffect, useRef, useState } from "react";
import { Arrow } from "@/components/Arrow.jsx";
import { Mark } from "@/components/Board.jsx";
import { MoveText } from "@/components/MoveText.jsx";
import { useText } from "@/hooks/useText.js";
import "./Card.css";

export function Card({
  isAboutChances = false,
  takesFocus = false,
  heading,
  swing = "",
  isGood = false,
  verdict = null,
  sentences,
  buttons,
  link = null,
  actions,
  children,
}) {
  const { t } = useText();
  const [isFromKeyboard, setIsFromKeyboard] = useState(false);
  const row = useRef(null);
  const title = useRef(null);
  useEffect(() => {
    if (takesFocus) title.current.focus({ preventScroll: true });
  }, [takesFocus]);

  const offered = [...buttons, link].map((button) => button?.action).join(" ");

  useEffect(() => {
    if (isFromKeyboard && document.activeElement === document.body) row.current?.querySelector("button")?.focus();
  }, [isFromKeyboard, offered]);

  function press(event, action) {
    setIsFromKeyboard(event.detail === 0);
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
          {swing && (
            <span className="card__swing">
              {isAboutChances && <small>{t("chancesWere")} </small>}
              <b className={isGood ? "good" : "bad"}>{swing}</b>
            </span>
          )}
        </div>
        <p>
          <MoveText>{sentences.join(" ")}</MoveText>
        </p>
      </div>
      {(buttons.length > 0 || link) && (
        <div className="buttons" ref={row}>
          {buttons.map(({ action, label, isMain, isOnward }) => (
            <button
              key={action}
              type="button"
              className={`button ${isMain ? "button--main" : ""}`}
              onClick={(event) => press(event, action)}
            >
              <span>
                <MoveText>{label}</MoveText>
              </span>
              {isOnward && <Arrow />}
            </button>
          ))}
          {link && (
            <button type="button" className="button button--back" onClick={(event) => press(event, link.action)}>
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
