import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PassingButton } from "@/components/PassingButton.jsx";
import { isSecondPress, notePointer } from "@/double-press.js";
import "./Hint.css";

const OPENS_AFTER_MS = 200;
const CLOSES_AFTER_MS = 500;

export function Hint({ label, children }) {
  const hint = useRef(null);
  const text = useRef(null);
  const moment = useRef(null);
  const [state, setState] = useState("closed");
  const isPressed = state === "pressed";
  const isOpen = isPressed || state === "pointedAt";

  useEffect(() => () => clearTimeout(moment.current), []);

  useLayoutEffect(() => {
    if (!isOpen) return;
    const { classList } = text.current;
    classList.toggle("hint__text--below", text.current.getBoundingClientRect().top < 0);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const { current } = hint;
    const dismiss = () => setState("dismissed");
    const closeFromOutside = ({ target }) => !current.contains(target) && dismiss();
    const closeWithEscape = ({ key }) => key === "Escape" && dismiss();
    document.addEventListener("pointerup", closeFromOutside);
    document.addEventListener("focusin", closeFromOutside);
    document.addEventListener("keydown", closeWithEscape);
    return () => {
      document.removeEventListener("pointerup", closeFromOutside);
      document.removeEventListener("focusin", closeFromOutside);
      document.removeEventListener("keydown", closeWithEscape);
    };
  }, [isOpen]);

  const changeAfter = (ms, next) => {
    clearTimeout(moment.current);
    moment.current = setTimeout(() => setState(next), ms);
  };
  const enter = () => setState((now) => (now === "dismissed" ? "closed" : now));
  const move = ({ pointerType }) =>
    pointerType === "mouse" && changeAfter(OPENS_AFTER_MS, (now) => (now === "closed" ? "pointedAt" : now));
  const leave = () => changeAfter(CLOSES_AFTER_MS, (now) => (now === "pointedAt" ? "closed" : now));
  const press = (event) => !isSecondPress(event) && setState(isPressed ? "dismissed" : "pressed");

  return (
    <div ref={hint} className="hint" onPointerEnter={enter} onPointerMove={move} onPointerLeave={leave}>
      <PassingButton className="hint__label" aria-expanded={isOpen} onPointerDown={notePointer} onClick={press}>
        {label}
      </PassingButton>
      <div role="status">
        {isOpen && (
          <p ref={text} className="hint__text">
            {children}
          </p>
        )}
      </div>
    </div>
  );
}
